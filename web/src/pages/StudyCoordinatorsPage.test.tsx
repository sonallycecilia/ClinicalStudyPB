import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StudyCoordinatorsPage } from './StudyCoordinatorsPage';
import type { AdminStudySummary } from '../studies/studyCoordinatorsApi';
import type { User } from '../types';

const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request: mockRequest }) }));

const SLEEP = 'e34e7889-4221-4a63-9f15-5e4d60c5955b';
const MEMORY = '0b5f7c1e-8a4d-4c2b-9e11-3f6a2d7c8b90';
const account = (id: string, name: string, role: User['role'], status: User['status'] = 'Ativo'): User =>
  ({ id, name, email: `${id}@example.test`, phone: '83999990000', role, status, createdAt: '2026-10-01T12:00:00.000Z' });
const rafael = account('c1', 'Rafael Lima', 'Coordenador');
const bianca = account('c2', 'Bianca Rocha', 'Coordenador');
const users = [account('a1', 'Ana Admin', 'Administrador'), rafael, bianca, account('c3', 'Carlos Inativo', 'Coordenador', 'Inativo'), account('p1', 'Paula Pesquisadora', 'Pesquisador')];
const summary = (user: User) => ({ id: user.id, name: user.name, email: user.email });
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;

/** Simula a API: GET /admin/studies, GET /users e PUT/DELETE com expectedCoordinatorId. */
function server(initial: Record<string, User | null>, overrides: Partial<Record<'PUT' | 'DELETE', Response>> = {}) {
  const links: Record<string, ReturnType<typeof summary> | null> = Object.fromEntries(Object.entries(initial).map(([id, user]) => [id, user ? summary(user) : null]));
  const studies = (): AdminStudySummary[] => [
    { id: SLEEP, code: 'EST-001', title: 'Qualidade do sono', status: 'planejamento', coordinator: links[SLEEP] ?? null },
    { id: MEMORY, code: 'EST-002', title: 'Memória em idosos', status: 'execução', coordinator: links[MEMORY] ?? null },
  ];
  mockRequest.mockImplementation(async (path: string, init: RequestInit = {}) => {
    const method = (init.method ?? 'GET') as 'GET' | 'PUT' | 'DELETE';
    if (path === '/users') return json(users);
    if (path === '/admin/studies') return json(studies());
    const [, studyId] = /\/studies\/([^/]+)\/coordinators/.exec(path)!;
    const expected = new URL(path, 'http://x').searchParams.get('expectedCoordinatorId');
    if (overrides[method as 'PUT' | 'DELETE']) return overrides[method as 'PUT' | 'DELETE'];
    if ((links[studyId]?.id ?? 'none') !== expected) return json({ message: 'O Coordenador do estudo foi alterado por outra operação. Atualize os dados e tente novamente.' }, 409);
    links[studyId] = method === 'DELETE' ? null : summary(users.find((user) => path.includes(`/coordinators/${user.id}?`))!);
    return json({ studyId, coordinator: links[studyId] });
  });
  return { set: (studyId: string, user: User | null) => { links[studyId] = user ? summary(user) : null; } };
}

const renderPage = (query = '') => render(<MemoryRouter initialEntries={[`/administracao/coordenadores${query}`]}><StudyCoordinatorsPage /></MemoryRouter>);
const calls = (method: string) => mockRequest.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method).map(([path]) => path as string);
const panel = () => screen.getByRole('region', { name: 'Coordenador do estudo' });
const openStudy = async (code: string) => fireEvent.click(await screen.findByRole('button', { name: `Gerenciar Coordenador do estudo ${code}` }));
const selectCoordinator = async (user: User) => {
  const select = within(panel()).getByRole('combobox');
  await waitFor(() => expect(within(select).getByRole('option', { name: new RegExp(user.name) })).toBeTruthy());
  fireEvent.change(select, { target: { value: user.id } });
};

describe('StudyCoordinatorsPage — RF01/V1', () => {
  beforeEach(() => { mockRequest.mockReset(); });
  afterEach(cleanup);

  it('lista estudos com código, título, fase e Coordenador, e filtra por título ou código', async () => {
    server({ [MEMORY]: rafael });
    renderPage();
    const table = await screen.findByRole('table');
    await within(table).findByText('Qualidade do sono');
    expect(within(table).getByText('Sem coordenador')).toBeTruthy();
    expect(within(table).getByText('Rafael Lima')).toBeTruthy();
    expect(within(table).getByText('Execução')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Buscar por título ou código'), { target: { value: 'memoria' } });
    expect(within(table).queryByText('Qualidade do sono')).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('Buscar por título ou código'), { target: { value: 'est-001' } });
    expect(within(table).getByText('Qualidade do sono')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Buscar por título ou código'), { target: { value: 'inexistente' } });
    expect(within(table).getByText('Nenhum estudo corresponde à busca.')).toBeTruthy();
  });

  it('atribui com expectedCoordinatorId=none, lista só Coordenadores ativos e atualiza a tabela', async () => {
    server({});
    renderPage();
    await openStudy('EST-001');
    expect(within(panel()).getByText('Sem coordenador')).toBeTruthy();
    const select = within(panel()).getByRole('combobox');
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(3));
    expect(within(select).queryByText(/Carlos Inativo|Paula|Ana Admin/)).toBeNull();
    await selectCoordinator(rafael);
    fireEvent.click(within(panel()).getByRole('button', { name: /Atribuir/ }));
    expect(await screen.findByText('Rafael Lima foi atribuído ao estudo EST-001.')).toBeTruthy();
    expect(calls('PUT')).toEqual([`/studies/${SLEEP}/coordinators/c1?expectedCoordinatorId=none`]);
    expect(within(screen.getByRole('table')).getByText('Rafael Lima')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('confirma a substituição identificando os dois Coordenadores e envia o vínculo esperado', async () => {
    server({ [SLEEP]: rafael });
    renderPage(`?estudo=${SLEEP}`);
    await waitFor(() => expect(within(panel()).getByText(rafael.email)).toBeTruthy());
    await selectCoordinator(bianca);
    fireEvent.click(within(panel()).getByRole('button', { name: /Substituir/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Rafael Lima será substituído por Bianca Rocha no estudo EST-001');
    expect(calls('PUT')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar substituição' }));
    expect(await screen.findByText('Rafael Lima foi substituído por Bianca Rocha no estudo EST-001.')).toBeTruthy();
    expect(calls('PUT')).toEqual([`/studies/${SLEEP}/coordinators/c2?expectedCoordinatorId=c1`]);
    expect(within(panel()).getByText(bianca.email)).toBeTruthy();
  });

  it('confirma e remove o vínculo, voltando a "Sem coordenador"', async () => {
    server({ [SLEEP]: rafael });
    renderPage(`?estudo=${SLEEP}`);
    fireEvent.click(await within(await screen.findByRole('region', { name: 'Coordenador do estudo' })).findByRole('button', { name: /Remover/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Rafael Lima perderá o acesso ao estudo EST-001');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover Coordenador' }));
    await waitFor(() => expect(within(panel()).getByText('Sem coordenador')).toBeTruthy());
    expect(calls('DELETE')).toEqual([`/studies/${SLEEP}/coordinators?expectedCoordinatorId=c1`]);
  });

  it('em 409 por dados desatualizados informa o conflito e recarrega os estudos', async () => {
    const api = server({ [SLEEP]: rafael });
    renderPage(`?estudo=${SLEEP}`);
    await waitFor(() => expect(within(panel()).getByText(rafael.email)).toBeTruthy());
    api.set(SLEEP, bianca);
    fireEvent.click(within(panel()).getByRole('button', { name: /Remover/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover Coordenador' }));
    expect(await screen.findByText(/foi alterado por outra operação/)).toBeTruthy();
    await waitFor(() => expect(within(panel()).getByText(bianca.email)).toBeTruthy());
    expect(screen.getByText(/foi alterado por outra operação/)).toBeTruthy();
    expect(calls('GET').filter((path) => path === '/admin/studies')).toHaveLength(2);
  });

  it('trata conflito de lock concorrente (409) da API', async () => {
    server({ [SLEEP]: rafael }, { PUT: json({ message: 'Outra alteração do vínculo de Coordenador está em andamento para este estudo.' }, 409) });
    renderPage(`?estudo=${SLEEP}`);
    await waitFor(() => expect(within(panel()).getByText(rafael.email)).toBeTruthy());
    await selectCoordinator(bianca);
    fireEvent.click(within(panel()).getByRole('button', { name: /Substituir/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar substituição' }));
    expect(await screen.findByText(/está em andamento/)).toBeTruthy();
  });

  it('sinaliza Coordenador vinculado que foi inativado e permite substituí-lo ou removê-lo', async () => {
    const carlos = users.find((user) => user.id === 'c3')!;
    server({ [SLEEP]: carlos });
    renderPage(`?estudo=${SLEEP}`);
    await waitFor(() => expect(within(panel()).getByText(/Conta inativa: o vínculo continua registrado/)).toBeTruthy());
    expect(within(screen.getByRole('table')).getByText('Inativo')).toBeTruthy();
    const select = within(panel()).getByRole('combobox');
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(3));
    expect(within(select).queryByText(/Carlos Inativo/)).toBeNull();
    expect(within(panel()).getByRole('button', { name: /Remover/ })).toBeTruthy();
    await selectCoordinator(rafael);
    fireEvent.click(within(panel()).getByRole('button', { name: /Substituir/ }));
    expect(screen.getByRole('dialog').textContent).toContain('Carlos Inativo será substituído por Rafael Lima');
  });

  it('informa estudo da URL inexistente ou inválido, lista vazia e erro de carregamento', async () => {
    server({});
    renderPage('?estudo=00000000-0000-4000-8000-000000000000');
    expect(await screen.findByText('Estudo não encontrado.')).toBeTruthy();
    cleanup();
    renderPage('?estudo=abc');
    expect(await screen.findByText('Identificador de estudo inválido.')).toBeTruthy();
    cleanup();
    mockRequest.mockImplementation(async (path: string) => json(path === '/users' ? users : []));
    renderPage();
    expect(await screen.findByText('Nenhum estudo cadastrado.')).toBeTruthy();
    cleanup();
    mockRequest.mockImplementation(async (path: string) => path === '/users' ? json(users) : json({ message: 'Seu perfil não tem permissão para este recurso.' }, 403));
    renderPage();
    expect(await screen.findByText('Seu perfil não tem permissão para este recurso.')).toBeTruthy();
    await act(async () => {});
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StudyCoordinatorsPage } from './StudyCoordinatorsPage';
import type { User } from '../types';

const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request: mockRequest }) }));

const STUDY = 'e34e7889-4221-4a63-9f15-5e4d60c5955b';
const account = (id: string, name: string, role: User['role'], status: User['status'] = 'Ativo'): User =>
  ({ id, name, email: `${id}@example.test`, phone: '83999990000', role, status, createdAt: '2026-10-01T12:00:00.000Z' });
const rafael = account('c1', 'Rafael Lima', 'Coordenador');
const bianca = account('c2', 'Bianca Rocha', 'Coordenador');
const users = [account('a1', 'Ana Admin', 'Administrador'), rafael, bianca, account('c3', 'Carlos Inativo', 'Coordenador', 'Inativo'), account('p1', 'Paula Pesquisadora', 'Pesquisador')];
const summary = (user: User) => ({ id: user.id, name: user.name, email: user.email });
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;

/** Roteia as chamadas por método e caminho; `current` simula o vínculo vigente no servidor. */
function server(initial: User | null, overrides: Partial<Record<'PUT' | 'DELETE', Response>> = {}) {
  let current = initial ? summary(initial) : null;
  mockRequest.mockImplementation(async (path: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    if (path === '/users') return json(users);
    if (method === 'GET') return json({ studyId: STUDY, coordinator: current });
    if (overrides[method as 'PUT' | 'DELETE']) return overrides[method as 'PUT' | 'DELETE'];
    if (method === 'PUT') current = summary(users.find((user) => path.endsWith(user.id))!);
    if (method === 'DELETE') current = null;
    return json({ studyId: STUDY, coordinator: current });
  });
  return { setCurrent: (user: User | null) => { current = user ? summary(user) : null; } };
}

const renderPage = (query = `?estudo=${STUDY}`) => render(<MemoryRouter initialEntries={[`/administracao/coordenadores${query}`]}><StudyCoordinatorsPage /></MemoryRouter>);
const calls = (method: string) => mockRequest.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);
const selectCoordinator = async (name: string) => {
  const select = await screen.findByRole('combobox');
  await waitFor(() => expect(within(select).getByRole('option', { name: new RegExp(name) })).toBeTruthy());
  fireEvent.change(select, { target: { value: users.find((user) => user.name === name)!.id } });
};

describe('StudyCoordinatorsPage — RF01/V1', () => {
  beforeEach(() => mockRequest.mockReset());
  afterEach(cleanup);

  it('exibe "Sem coordenador", lista só Coordenadores ativos e atribui sem recarregar a página', async () => {
    server(null);
    renderPage();
    expect(await screen.findByText('Sem coordenador')).toBeTruthy();
    const select = await screen.findByRole('combobox');
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(3));
    expect(within(select).queryByText(/Carlos Inativo|Paula|Ana Admin/)).toBeNull();
    await selectCoordinator('Rafael Lima');
    fireEvent.click(screen.getByRole('button', { name: /Atribuir/ }));
    expect(await screen.findByText('Rafael Lima foi atribuído ao estudo.')).toBeTruthy();
    expect(calls('PUT')[0][0]).toBe(`/studies/${STUDY}/coordinators/c1`);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('confirma a substituição identificando os dois Coordenadores', async () => {
    server(rafael);
    renderPage();
    await screen.findByText(rafael.email);
    await selectCoordinator('Bianca Rocha');
    fireEvent.click(screen.getByRole('button', { name: /Substituir/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Rafael Lima será substituído por Bianca Rocha');
    expect(calls('PUT')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar substituição' }));
    expect(await screen.findByText('Rafael Lima foi substituído por Bianca Rocha.')).toBeTruthy();
    expect(screen.getByText(bianca.email)).toBeTruthy();
  });

  it('confirma e remove o vínculo, voltando a "Sem coordenador"', async () => {
    server(rafael);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Remover/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Rafael Lima perderá o acesso');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover Coordenador' }));
    expect(await screen.findByText('Sem coordenador')).toBeTruthy();
    expect(calls('DELETE')).toHaveLength(1);
  });

  it('não grava quando outro Administrador alterou o vínculo e exibe o vigente', async () => {
    const api = server(rafael);
    renderPage();
    await screen.findByText(rafael.email);
    api.setCurrent(null);
    fireEvent.click(screen.getByRole('button', { name: /Remover/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover Coordenador' }));
    expect(await screen.findByText(/foi alterado por outra pessoa/)).toBeTruthy();
    expect(screen.getByText('Sem coordenador')).toBeTruthy();
    expect(calls('DELETE')).toHaveLength(0);
  });

  it('trata o conflito 409 da API e recarrega o vínculo', async () => {
    server(rafael, { PUT: json({ message: 'Outra alteração do vínculo de Coordenador está em andamento para este estudo.' }, 409) });
    renderPage();
    await screen.findByText(rafael.email);
    await selectCoordinator('Bianca Rocha');
    fireEvent.click(screen.getByRole('button', { name: /Substituir/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar substituição' }));
    expect(await screen.findByText(/está em andamento/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(rafael.email)).toBeTruthy());
    expect(screen.getByText(/está em andamento/)).toBeTruthy();
  });

  it('informa estudo inexistente e identificador inválido', async () => {
    mockRequest.mockImplementation(async (path: string) => path === '/users' ? json(users) : json({ message: 'Estudo não encontrado.' }, 404));
    renderPage();
    expect(await screen.findByText('Estudo não encontrado.')).toBeTruthy();
    cleanup();
    renderPage('');
    fireEvent.change(screen.getByPlaceholderText(/Identificador do estudo/), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    expect(screen.getByText('Informe o identificador (UUID) do estudo.')).toBeTruthy();
    await act(async () => {});
  });
});

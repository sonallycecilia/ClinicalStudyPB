import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StudiesPage } from './StudiesPage';
import { StudiesApiError, type Study, type StudyStatus } from '../studies/studiesApi';
import type { WebUser } from '../types';

const { mockList, mockDetail, mockUseAuth, mockRequest } = vi.hoisted(() => ({
  mockList: vi.fn(), mockDetail: vi.fn(), mockUseAuth: vi.fn(), mockRequest: vi.fn(),
}));
vi.mock('../auth/AuthContext', () => ({ useAuth: mockUseAuth }));
vi.mock('../studies/studiesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../studies/studiesApi')>()),
  studiesApi: { list: mockList, detail: mockDetail, create: vi.fn(), update: vi.fn(), transitionStatus: vi.fn() },
}));

const account = (id: string, role: WebUser['role']): WebUser =>
  ({ id, name: `Conta ${id}`, email: `${id}@example.test`, phone: '83999990000', role, status: 'Ativo', createdAt: '2026-10-01T12:00:00.000Z' });
const coordinator = account('coordinator-a', 'Coordenador');
const study = (id: string, title: string, status: StudyStatus = 'recrutamento'): Study => ({
  id, code: id.toUpperCase(), title, objective: 'Objetivo fictício.', researcherId: 'researcher-id', researcher: 'Marina Costa',
  startDate: '2026-10-01', endDate: '2026-12-31', participantLimit: 10, participantsLinked: 2, status, kind: 'Estudo observacional', symbol: 'moon',
});
const studyA = study('est-a', 'Estudo A');

const setUser = (user: WebUser) => mockUseAuth.mockReturnValue({ user, accessToken: `token-${user.id}`, request: mockRequest });

beforeEach(() => {
  [mockList, mockDetail, mockRequest].forEach((mock) => mock.mockReset());
  // Critérios, visitas previstas e atividades: listas vazias autorizadas.
  mockRequest.mockImplementation(async () => ({ ok: true, status: 200, json: async () => [] }) as unknown as Response);
  setUser(coordinator);
});
afterEach(cleanup);

describe('StudiesPage — Coordenador vinculado (S4-CONT-WEB1-01)', () => {
  it('lista somente os estudos devolvidos pela API, sem criar, editar ou alterar a fase', async () => {
    mockList.mockResolvedValue([studyA]);
    render(<StudiesPage />);
    expect(await screen.findByRole('heading', { name: 'Estudo A' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Estudos vinculados' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Cadastrar estudo/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ações de Estudo A' }));
    expect(screen.getByRole('button', { name: /Ver detalhes/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Editar estudo/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Alterar estado/ })).toBeNull();
  });

  it.each(['planejamento', 'recrutamento', 'execução', 'encerrado'] as const)('consulta o protocolo somente leitura em %s', async (status) => {
    const current = study('est-a', 'Estudo A', status);
    mockList.mockResolvedValue([current]);
    mockDetail.mockResolvedValue(current);
    render(<StudiesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ações de Estudo A' }));
    fireEvent.click(screen.getByRole('button', { name: /Ver detalhes/ }));
    expect(await screen.findByRole('heading', { name: 'Critérios do Estudo' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Visitas previstas' })).toBeTruthy();
    expect(screen.getByText(/Consulta do protocolo/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Nenhuma visita prevista cadastrada para este estudo.')).toBeTruthy());
    for (const name of [/Editar estudo/, /Alterar estado/, /Cadastrar visita/, /Editar visita/, /Adicionar atividade/]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('heading', { name: 'Visitas agendadas' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Histórico por participante' })).toBeNull();
    expect(mockRequest.mock.calls.every(([, init]) => !init?.method || init.method === 'GET')).toBe(true);
  });

  it('exibe estado vazio quando o Coordenador não tem vínculos', async () => {
    mockList.mockResolvedValue([]);
    render(<StudiesPage />);
    expect(await screen.findByText('Nenhum estudo vinculado a você. Aguarde a designação pelo Administrador.')).toBeTruthy();
  });

  it('em 403 no detalhe (vínculo revogado) descarta o estudo e consulta a lista de novo', async () => {
    mockList.mockResolvedValueOnce([studyA]).mockResolvedValueOnce([]);
    mockDetail.mockRejectedValue(new StudiesApiError('O estudo não está vinculado ao Coordenador.', 403));
    render(<StudiesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ações de Estudo A' }));
    fireEvent.click(screen.getByRole('button', { name: /Ver detalhes/ }));
    expect(await screen.findByText('Você não tem mais acesso a este estudo. A lista foi atualizada.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Estudo A' })).toBeNull();
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/Nenhum estudo vinculado a você/)).toBeTruthy();
  });

  it('em 403 na listagem não mantém estudos carregados anteriormente', async () => {
    mockList.mockRejectedValue(new StudiesApiError('A conta precisa estar ativa para consultar estudos.', 403));
    render(<StudiesPage />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Estudo A' })).toBeNull();
  });

  it('ao trocar de usuário descarta os estudos do anterior antes da nova resposta', async () => {
    mockList.mockResolvedValueOnce([studyA]).mockReturnValueOnce(new Promise(() => {}));
    const view = render(<StudiesPage />);
    expect(await screen.findByRole('heading', { name: 'Estudo A' })).toBeTruthy();
    setUser(account('coordinator-b', 'Coordenador'));
    view.rerender(<StudiesPage />);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Estudo A' })).toBeNull());
    expect(within(document.body).getByText('Carregando estudos da API...')).toBeTruthy();
  });

  const respond = (byPath: (path: string) => { status: number; body: unknown } | undefined) =>
    mockRequest.mockImplementation(async (path: string) => {
      const { status, body } = byPath(path) ?? { status: 200, body: [] };
      return { ok: status < 400, status, json: async () => body } as unknown as Response;
    });
  const openDetails = async (title: string) => {
    fireEvent.click(await screen.findByRole('button', { name: `Ações de ${title}` }));
    fireEvent.click(screen.getByRole('button', { name: /Ver detalhes/ }));
  };
  const forbidden = { status: 403, body: { message: 'O estudo não está vinculado ao Coordenador.' } };

  it.each([['critérios', '/criteria'], ['visitas previstas', '/visits'], ['critérios e visitas', '/']])(
    'com o detalhe aberto, 403 em %s descarta o estudo, volta à lista e não seleciona outro', async (_label, fragment) => {
      const studyB = study('est-b', 'Estudo B');
      mockList.mockResolvedValueOnce([studyA, studyB]).mockResolvedValueOnce([studyB]);
      mockDetail.mockResolvedValue(studyA);
      respond((path) => path.includes('est-a') && path.includes(fragment) && !path.includes('est-b') ? forbidden : undefined);
      render(<StudiesPage />);
      await openDetails('Estudo A');
      expect(await screen.findByText('Você não tem mais acesso a este estudo. A lista foi atualizada.')).toBeTruthy();
      await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2));
      expect(await screen.findByRole('heading', { name: 'Estudo B' })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Estudo A' })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Critérios do Estudo' })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Visitas previstas' })).toBeNull();
      expect(screen.queryByText('Objetivo fictício.')).toBeNull();
    });

  it('erro isolado (500) em uma seção não é tratado como perda de acesso', async () => {
    mockList.mockResolvedValue([studyA]);
    mockDetail.mockResolvedValue(studyA);
    respond((path) => path.includes('/criteria') ? { status: 500, body: {} } : undefined);
    render(<StudiesPage />);
    await openDetails('Estudo A');
    expect(await screen.findByRole('heading', { name: 'Critérios do Estudo' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy());
    expect(screen.getByRole('heading', { name: 'Estudo A' })).toBeTruthy();
    expect(mockList).toHaveBeenCalledTimes(1);
  });

  it('ignora o detalhe atrasado de um estudo substituído por outra consulta', async () => {
    const studyB = study('est-b', 'Estudo B');
    let resolveA: (value: Study) => void = () => {};
    mockList.mockResolvedValue([studyA, studyB]);
    mockDetail.mockImplementation((_request: unknown, id: string) => id === 'est-a'
      ? new Promise<Study>((resolve) => { resolveA = resolve; })
      : Promise.resolve(studyB));
    render(<StudiesPage />);
    await openDetails('Estudo A');
    await openDetails('Estudo B');
    expect(await screen.findByRole('heading', { name: 'Critérios do Estudo' })).toBeTruthy();
    resolveA(studyA);
    await act(async () => {});
    expect(screen.getByRole('heading', { name: 'Estudo B' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Estudo A' })).toBeNull();
  });

  it('não reabre o detalhe quando a resposta chega depois da troca de usuário', async () => {
    let resolveA: (value: Study) => void = () => {};
    mockList.mockResolvedValueOnce([studyA]).mockResolvedValueOnce([studyA]);
    mockDetail.mockImplementation(() => new Promise<Study>((resolve) => { resolveA = resolve; }));
    const view = render(<StudiesPage />);
    await openDetails('Estudo A');
    setUser(account('coordinator-b', 'Coordenador'));
    view.rerender(<StudiesPage />);
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2));
    resolveA(studyA);
    await act(async () => {});
    expect(screen.queryByRole('heading', { name: 'Critérios do Estudo' })).toBeNull();
    expect(screen.queryByText('Consultando detalhes...')).toBeNull();
  });

  it('Pesquisador: 403 em uma seção mantém o detalhe e o erro local (comportamento preservado)', async () => {
    setUser(account('researcher-id', 'Pesquisador'));
    mockList.mockResolvedValue([studyA]);
    mockDetail.mockResolvedValue(studyA);
    respond((path) => path.includes('/criteria') ? { status: 403, body: { message: 'Você não tem permissão para acessar este estudo.' } } : undefined);
    render(<StudiesPage />);
    await openDetails('Estudo A');
    expect(await screen.findByText('Você não tem permissão para acessar este estudo.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Estudo A' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Editar estudo/ })).toBeTruthy();
    expect(screen.queryByText(/Você não tem mais acesso/)).toBeNull();
    expect(mockList).toHaveBeenCalledTimes(1);
  });

  it('mantém criação, edição e mudança de fase para o Pesquisador responsável', async () => {
    setUser({ ...account('researcher-id', 'Pesquisador') });
    mockList.mockResolvedValue([studyA]);
    render(<StudiesPage />);
    expect(await screen.findByRole('button', { name: /Cadastrar estudo/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ações de Estudo A' }));
    expect(screen.getByRole('button', { name: /Editar estudo/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Alterar estado/ })).toBeTruthy();
  });
});

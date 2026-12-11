import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { PendingRequestsPreview, RequestsPanel } from './RequestsPanel';
import { json, rescheduleWire, withdrawalWire } from './testData';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request, user: { role: 'Coordenador' } }) }));

const LIST_RESCHEDULE = '/studies/s1/reschedule-requests?status=Pendente';
const LIST_WITHDRAWAL = '/studies/s1/withdrawal-requests?status=Pendente';
const DECIDE_RESCHEDULE = '/studies/s1/reschedule-requests/81';
const COMPLETE_WITHDRAWAL = '/studies/s1/withdrawal-requests/91/completion';

const reschedule = rescheduleWire(81, { participantName: 'Bianca Oliveira', visitName: '3. Retorno' });
const withdrawal = withdrawalWire(91, { participantName: 'Lucas Martins', reason: 'Mudança de cidade' });
const panel = (props: Partial<Parameters<typeof RequestsPanel>[0]> = {}) => render(<MemoryRouter><RequestsPanel studyId="s1" writable {...props} /></MemoryRouter>);
const isDecision = (path?: unknown, init?: RequestInit) => typeof path === 'string' && (path === COMPLETE_WITHDRAWAL || (path === DECIDE_RESCHEDULE && init?.method === 'PATCH'));
const accepted = () => json(200, { requestId: 81, scheduledVisitId: 42, requestStatus: 'Aceita', scheduledDate: '2026-12-07' });
const refused = () => json(200, { requestId: 81, scheduledVisitId: 42, requestStatus: 'Recusada', scheduledDate: '2026-12-04' });
const completed = () => json(200, { requestId: 91, requestStatus: 'Efetivada', participationStatus: 'Retirado' });

/** Servidor simulado: listas mutáveis; `decide` trata a decisão e devolve a resposta. */
function server(lists: { reschedules: unknown[]; withdrawals: unknown[] }, decide: (path: string, init?: RequestInit) => Response | Promise<Response>) {
  request.mockImplementation(async (path?: string, init?: RequestInit) => {
    if (path === LIST_RESCHEDULE) return json(200, lists.reschedules);
    if (path === LIST_WITHDRAWAL) return json(200, lists.withdrawals);
    if (isDecision(path, init)) return decide(path as string, init);
    throw new Error(`Requisição inesperada: ${String(path)}`);
  });
}
beforeEach(() => { request.mockReset(); });
afterEach(cleanup);

describe('RequestsPanel — pedidos pendentes (S4-W2-03)', () => {
  it('lista reagendamentos e retiradas do estudo com data vigente, data sugerida e motivo', async () => {
    server({ reschedules: [reschedule], withdrawals: [withdrawal] }, () => accepted());
    panel();
    expect(screen.getByText('Consultando pedidos…')).toBeTruthy();
    const table = await screen.findByRole('table', { name: 'Pedidos pendentes do estudo' });
    expect(request).toHaveBeenCalledWith(LIST_RESCHEDULE, { signal: expect.any(AbortSignal) });
    expect(request).toHaveBeenCalledWith(LIST_WITHDRAWAL, { signal: expect.any(AbortSignal) });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('Reagendamento')).toBeTruthy();
    expect(within(rows[0]).getByText('3. Retorno')).toBeTruthy();
    expect(within(rows[0]).getByText('04/12/2026')).toBeTruthy();
    expect(within(rows[0]).getByText('07/12/2026')).toBeTruthy();
    expect(within(rows[0]).getByText('Conflito de horário')).toBeTruthy();
    expect(within(rows[1]).getByText('Retirada')).toBeTruthy();
    expect(within(rows[1]).getByText('Mudança de cidade')).toBeTruthy();
    expect(within(rows[1]).getAllByText('—')).toHaveLength(3);
  });

  it('identifica o pedido pela visita ou pela participação quando a resposta não traz o nome', async () => {
    server({ reschedules: [rescheduleWire(81)], withdrawals: [withdrawalWire(91)] }, () => accepted());
    panel();
    expect(await screen.findByText('Visita 42')).toBeTruthy();
    expect(screen.getByText('Participação 27')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aceitar reagendamento de Visita 42' })).toBeTruthy();
  });

  it('aceita um reagendamento, mostra o resultado e atualiza a lista', async () => {
    const lists = { reschedules: [reschedule], withdrawals: [withdrawal] };
    server(lists, (_path, init) => { lists.reschedules = []; expect(JSON.parse(init!.body as string)).toEqual({ status: 'Aceita' }); return accepted(); });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Aceitar reagendamento de Bianca Oliveira' }));
    const result = await screen.findByText('Reagendamento de Bianca Oliveira aceito.');
    expect(result).toBeTruthy();
    // a linha decidida some: o foco vai ao resultado, não se perde no <body>
    await vi.waitFor(() => expect(document.activeElement).toBe(result.closest('p')));
    await vi.waitFor(() => expect(screen.queryByText('Bianca Oliveira')).toBeNull());
    expect(screen.getByText('Lucas Martins')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(DECIDE_RESCHEDULE, expect.objectContaining({ method: 'PATCH' }));
  });

  it('recusa um reagendamento', async () => {
    const lists = { reschedules: [reschedule], withdrawals: [] as unknown[] };
    server(lists, (_path, init) => { lists.reschedules = []; expect(JSON.parse(init!.body as string)).toEqual({ status: 'Recusada' }); return refused(); });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar reagendamento de Bianca Oliveira' }));
    expect(await screen.findByText('Reagendamento de Bianca Oliveira recusado.')).toBeTruthy();
  });

  it('efetiva uma retirada sem corpo e não oferece recusa', async () => {
    const lists = { reschedules: [] as unknown[], withdrawals: [withdrawal] };
    server(lists, () => { lists.withdrawals = []; return completed(); });
    panel();
    const button = await screen.findByRole('button', { name: 'Efetivar retirada de Lucas Martins' });
    expect(screen.queryByRole('button', { name: /Recusar/ })).toBeNull();
    fireEvent.click(button);
    expect(await screen.findByText('Retirada de Lucas Martins efetivada.')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(COMPLETE_WITHDRAWAL, { method: 'PUT' });
    await vi.waitFor(() => expect(screen.queryByText('Lucas Martins')).toBeNull());
  });

  it('informa que a retirada já foi registrada diretamente pela equipe e remove o pedido da lista (DV-04)', async () => {
    const lists = { reschedules: [] as unknown[], withdrawals: [withdrawal] };
    server(lists, () => {
      lists.withdrawals = [];
      return json(200, { requestId: 91, requestStatus: 'Encerrada por retirada direta', participationStatus: 'Retirado' });
    });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Efetivar retirada de Lucas Martins' }));
    expect(await screen.findByText('A retirada de Lucas Martins já havia sido registrada diretamente pela equipe (RF16). Pedido no estado “Encerrada por retirada direta”.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await vi.waitFor(() => expect(screen.queryByText('Lucas Martins')).toBeNull());
  });

  it('impede enviar duas decisões ao mesmo tempo', async () => {
    let finish!: (response: Response) => void;
    server({ reschedules: [reschedule], withdrawals: [withdrawal] }, () => new Promise<Response>((resolve) => { finish = resolve; }));
    panel();
    const accept = await screen.findByRole('button', { name: 'Aceitar reagendamento de Bianca Oliveira' });
    fireEvent.click(accept);
    fireEvent.click(accept);
    fireEvent.click(screen.getByRole('button', { name: 'Efetivar retirada de Lucas Martins' }));
    expect(request.mock.calls.filter(([path, init]) => isDecision(path, init))).toHaveLength(1);
    expect((screen.getByRole('button', { name: 'Efetivar retirada de Lucas Martins' }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => finish(accepted()));
    expect((screen.getByRole('button', { name: 'Efetivar retirada de Lucas Martins' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('mostra erro de permissão e mantém o pedido na lista', async () => {
    server({ reschedules: [reschedule], withdrawals: [] }, () => json(403, { message: 'interno' }));
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Aceitar reagendamento de Bianca Oliveira' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Você não tem permissão para acessar este estudo.');
    expect(screen.getByText('Bianca Oliveira')).toBeTruthy();
    expect(screen.queryByText(/aceito\./)).toBeNull();
  });

  it('permite reenviar após falha de rede sem duplicar a decisão', async () => {
    let attempts = 0;
    const lists = { reschedules: [reschedule], withdrawals: [] as unknown[] };
    server(lists, () => {
      attempts += 1;
      if (attempts === 1) throw new TypeError('Failed to fetch');
      lists.reschedules = [];
      return accepted();
    });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Aceitar reagendamento de Bianca Oliveira' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível comunicar com o servidor.');
    fireEvent.click(screen.getByRole('button', { name: 'Aceitar reagendamento de Bianca Oliveira' }));
    expect(await screen.findByText('Reagendamento de Bianca Oliveira aceito.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(attempts).toBe(2);
  });

  it('trata pedido já processado (409) mostrando a mensagem e atualizando a lista', async () => {
    const lists = { reschedules: [reschedule], withdrawals: [] as unknown[] };
    server(lists, () => { lists.reschedules = []; return json(409, { message: 'Este pedido já foi processado.' }); });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Aceitar reagendamento de Bianca Oliveira' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Este pedido já foi processado.');
    expect(await screen.findByText('Nenhum pedido pendente neste estudo.')).toBeTruthy();
  });

  it('bloqueia as decisões em estudo encerrado', async () => {
    server({ reschedules: [reschedule], withdrawals: [withdrawal] }, () => accepted());
    panel({ writable: false });
    expect(await screen.findByText('Estudo encerrado: pedidos não podem ser decididos.')).toBeTruthy();
    for (const name of ['Aceitar reagendamento de Bianca Oliveira', 'Recusar reagendamento de Bianca Oliveira', 'Efetivar retirada de Lucas Martins']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('filtra pelo participante e mantém pedidos sem participação identificada', async () => {
    server({ reschedules: [reschedule], withdrawals: [withdrawal, withdrawalWire(92, { participationId: 31, participantName: 'Carla Mendes' })] }, () => accepted());
    panel({ participationId: '27' });
    await screen.findByText('Lucas Martins');
    expect(screen.queryByText('Carla Mendes')).toBeNull();
    expect(screen.getByText('Bianca Oliveira')).toBeTruthy();
  });

  it('informa quando não há pedidos', async () => {
    server({ reschedules: [], withdrawals: [] }, () => accepted());
    panel();
    expect(await screen.findByText('Nenhum pedido pendente neste estudo.')).toBeTruthy();
  });

  it('mostra falha da consulta com nova tentativa', async () => {
    let failing = true;
    request.mockImplementation(async (path?: string) => failing ? json(500, null) : json(200, path === LIST_RESCHEDULE ? [reschedule] : []));
    panel();
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os pedidos.');
    failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Bianca Oliveira')).toBeTruthy();
  });
});

describe('PendingRequestsPreview — resumo no painel', () => {
  const Where = () => <output aria-label="URL">{useLocation().pathname + useLocation().search}</output>;

  it('mostra a contagem e leva à tela de decisão no mesmo estudo', async () => {
    request.mockImplementation(async (path?: string) => json(200, path === LIST_RESCHEDULE ? [reschedule] : [withdrawal]));
    render(<MemoryRouter><PendingRequestsPreview studyId="s1" /><Where /></MemoryRouter>);
    expect(await screen.findByText('pedidos aguardando decisão')).toBeTruthy();
    expect(screen.getByText('02')).toBeTruthy();
    expect(screen.getByText('Bianca Oliveira · Reagendamento')).toBeTruthy();
    expect(screen.getByText('Lucas Martins · Retirada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Analisar pedidos' }));
    expect(screen.getByLabelText('URL').textContent).toBe('/coordenador/reagendamentos?studyId=s1');
  });

  it('mostra erro recuperável', async () => {
    request.mockResolvedValueOnce(json(500, null)).mockResolvedValueOnce(json(500, null)).mockResolvedValue(json(200, []));
    render(<MemoryRouter><PendingRequestsPreview studyId="s1" /></MemoryRouter>);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os pedidos.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('pedidos aguardando decisão')).toBeTruthy();
  });
});

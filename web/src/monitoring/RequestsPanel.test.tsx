import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { PendingRequestsPreview, RequestsPanel } from './RequestsPanel';
import { json, pendingRequest } from './testData';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request, user: { role: 'Coordenador' } }) }));

const reschedule = pendingRequest('s1', 'r1', { participantName: 'Bianca Oliveira', participationId: 'p1' });
const withdrawal = pendingRequest('s1', 'r2', { participantName: 'Lucas Martins', participationId: 'p2', type: 'Retirada', visitName: null, requestedDate: null, reason: 'Mudança de cidade' });
const decided = (id: string, status: 'Aprovada' | 'Recusada') => json(201, { id, status, decidedAt: '2026-12-05T12:00:00.000Z' });
const panel = (props: Partial<Parameters<typeof RequestsPanel>[0]> = {}) => render(<MemoryRouter><RequestsPanel studyId="s1" writable {...props} /></MemoryRouter>);
const isDecision = (path?: unknown) => typeof path === 'string' && path.endsWith('/decision');
beforeEach(() => request.mockReset());
afterEach(cleanup);

describe('RequestsPanel — pedidos pendentes (S4-W2-03)', () => {
  it('lista os pendentes do estudo com tipo, visita, data sugerida e motivo', async () => {
    request.mockResolvedValue(json(200, [reschedule, withdrawal]));
    panel();
    expect(screen.getByText('Consultando pedidos…')).toBeTruthy();
    const table = await screen.findByRole('table', { name: 'Pedidos pendentes do estudo' });
    expect(request).toHaveBeenCalledWith('/studies/s1/requests?status=Pendente', { signal: expect.any(AbortSignal) });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('Reagendamento')).toBeTruthy();
    expect(within(rows[0]).getByText('3. Retorno')).toBeTruthy();
    expect(within(rows[0]).getByText('Conflito de horário')).toBeTruthy();
    expect(within(rows[1]).getByText('Retirada')).toBeTruthy();
    expect(within(rows[1]).getAllByText('—')).toHaveLength(2);
  });

  it('aprova um pedido, mostra o resultado e atualiza a lista', async () => {
    let pending = [reschedule, withdrawal];
    request.mockImplementation(async (path: string, init?: RequestInit) => {
      if (isDecision(path)) { pending = pending.filter((item) => item.id !== 'r1'); expect(JSON.parse(init!.body as string)).toEqual({ decision: 'Aprovada' }); return decided('r1', 'Aprovada'); }
      return json(200, pending);
    });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Aprovar pedido de Bianca Oliveira' }));
    expect(await screen.findByText('Pedido de reagendamento de Bianca Oliveira aprovado.')).toBeTruthy();
    await vi.waitFor(() => expect(screen.queryByText('Bianca Oliveira')).toBeNull());
    expect(screen.getByText('Lucas Martins')).toBeTruthy();
    expect(request).toHaveBeenCalledWith('/studies/s1/requests/r1/decision', expect.objectContaining({ method: 'POST' }));
  });

  it('recusa uma retirada', async () => {
    let pending = [reschedule, withdrawal];
    request.mockImplementation(async (path: string, init?: RequestInit) => {
      if (isDecision(path)) { pending = pending.filter((item) => item.id !== 'r2'); expect(JSON.parse(init!.body as string)).toEqual({ decision: 'Recusada' }); return decided('r2', 'Recusada'); }
      return json(200, pending);
    });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar pedido de Lucas Martins' }));
    expect(await screen.findByText('Pedido de retirada de Lucas Martins recusado.')).toBeTruthy();
  });

  it('impede enviar duas decisões ao mesmo tempo', async () => {
    let finish!: (response: Response) => void;
    request.mockImplementation(async (path: string) => isDecision(path) ? new Promise<Response>((resolve) => { finish = resolve; }) : json(200, [reschedule, withdrawal]));
    panel();
    const approve = await screen.findByRole('button', { name: 'Aprovar pedido de Bianca Oliveira' });
    fireEvent.click(approve);
    fireEvent.click(approve);
    fireEvent.click(screen.getByRole('button', { name: 'Recusar pedido de Lucas Martins' }));
    expect(request.mock.calls.filter(([path]) => isDecision(path))).toHaveLength(1);
    expect((screen.getByRole('button', { name: 'Recusar pedido de Lucas Martins' }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => finish(decided('r1', 'Aprovada')));
    expect((screen.getByRole('button', { name: 'Recusar pedido de Lucas Martins' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('mostra erro de permissão e mantém o pedido na lista', async () => {
    request.mockImplementation(async (path: string) => isDecision(path) ? json(403, { message: 'interno' }) : json(200, [reschedule]));
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Aprovar pedido de Bianca Oliveira' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Você não tem permissão para acessar este estudo.');
    expect(screen.getByText('Bianca Oliveira')).toBeTruthy();
    expect(screen.queryByText(/aprovado\./)).toBeNull();
  });

  it('permite reenviar após falha de rede sem duplicar a decisão', async () => {
    let attempts = 0;
    request.mockImplementation(async (path: string) => {
      if (!isDecision(path)) return json(200, attempts >= 2 ? [] : [reschedule]);
      attempts += 1;
      if (attempts === 1) throw new TypeError('Failed to fetch');
      return decided('r1', 'Aprovada');
    });
    panel();
    const approve = await screen.findByRole('button', { name: 'Aprovar pedido de Bianca Oliveira' });
    fireEvent.click(approve);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível comunicar com o servidor.');
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar pedido de Bianca Oliveira' }));
    expect(await screen.findByText('Pedido de reagendamento de Bianca Oliveira aprovado.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(attempts).toBe(2);
  });

  it('trata pedido já processado (409) mostrando a mensagem e atualizando a lista', async () => {
    let processed = false;
    request.mockImplementation(async (path: string) => {
      if (isDecision(path)) { processed = true; return json(409, { message: 'Este pedido já foi processado.' }); }
      return json(200, processed ? [] : [reschedule]);
    });
    panel();
    fireEvent.click(await screen.findByRole('button', { name: 'Aprovar pedido de Bianca Oliveira' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Este pedido já foi processado.');
    expect(await screen.findByText('Nenhum pedido pendente neste estudo.')).toBeTruthy();
  });

  it('bloqueia as decisões em estudo encerrado', async () => {
    request.mockResolvedValue(json(200, [reschedule]));
    panel({ writable: false });
    expect(await screen.findByText('Estudo encerrado: pedidos não podem ser decididos.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Aprovar pedido de Bianca Oliveira' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Recusar pedido de Bianca Oliveira' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('filtra pelo participante selecionado e informa quando não há pedidos', async () => {
    request.mockResolvedValue(json(200, [reschedule, withdrawal]));
    panel({ participationId: 'p2' });
    await screen.findByText('Lucas Martins');
    expect(screen.queryByText('Bianca Oliveira')).toBeNull();
    cleanup();
    request.mockReset().mockResolvedValue(json(200, []));
    panel();
    expect(await screen.findByText('Nenhum pedido pendente neste estudo.')).toBeTruthy();
  });

  it('mostra falha da consulta com nova tentativa', async () => {
    request.mockResolvedValueOnce(json(500, null)).mockResolvedValueOnce(json(200, [reschedule]));
    panel();
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os pedidos.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Bianca Oliveira')).toBeTruthy();
  });
});

describe('PendingRequestsPreview — resumo no painel', () => {
  const Where = () => <output aria-label="URL">{useLocation().pathname + useLocation().search}</output>;

  it('mostra a contagem e leva à tela de decisão no mesmo estudo', async () => {
    request.mockResolvedValue(json(200, [reschedule, withdrawal]));
    render(<MemoryRouter><PendingRequestsPreview studyId="s1" /><Where /></MemoryRouter>);
    expect(await screen.findByText('pedidos aguardando decisão')).toBeTruthy();
    expect(screen.getByText('02')).toBeTruthy();
    expect(screen.getByText('Bianca Oliveira · Reagendamento')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Analisar pedidos' }));
    expect(screen.getByLabelText('URL').textContent).toBe('/coordenador/reagendamentos?studyId=s1');
  });

  it('mostra erro recuperável', async () => {
    request.mockResolvedValueOnce(json(500, null)).mockResolvedValueOnce(json(200, []));
    render(<MemoryRouter><PendingRequestsPreview studyId="s1" /></MemoryRouter>);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os pedidos.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('pedidos aguardando decisão')).toBeTruthy();
  });
});

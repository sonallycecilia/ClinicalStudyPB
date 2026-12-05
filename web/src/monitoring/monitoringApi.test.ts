import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decideRequest, getIndicators, getReport, listPendingRequests, MONITORING_PATHS, reconcile } from './monitoringApi';
import { monitoringMock } from './monitoringMock';
import { indicators, json, pendingRequest, report } from './testData';

describe('contrato do monitoramento (RF19–RF22)', () => {
  it('consulta indicadores, relatório e pedidos nos caminhos do contrato, com codificação do id', async () => {
    const request = vi.fn().mockResolvedValueOnce(json(200, indicators('a/b'))).mockResolvedValueOnce(json(200, report('a/b'))).mockResolvedValueOnce(json(200, [pendingRequest('a/b', 'r1')]));
    const signal = new AbortController().signal;
    await expect(getIndicators(request, 'a/b', signal)).resolves.toEqual(indicators('a/b'));
    await expect(getReport(request, 'a/b', signal)).resolves.toEqual(report('a/b'));
    await expect(listPendingRequests(request, 'a/b', signal)).resolves.toEqual([pendingRequest('a/b', 'r1')]);
    expect(request.mock.calls.map(([path]) => path)).toEqual([MONITORING_PATHS.indicators('a/b'), MONITORING_PATHS.report('a/b'), MONITORING_PATHS.pendingRequests('a/b')]);
    expect(MONITORING_PATHS.indicators('a/b')).toBe('/studies/a%2Fb/indicators');
  });

  it.each([
    ['indicadores de outro estudo', indicators('outro')],
    ['taxa acima de 100', indicators('s1', { dropoutRate: 120 })],
    ['contagem negativa', indicators('s1', { candidates: -1 })],
    ['contagem decimal', indicators('s1', { included: 1.5 })],
    ['campo ausente', { studyId: 's1', candidates: 1 }],
  ])('rejeita %s', async (_label, body) => {
    await expect(getIndicators(vi.fn().mockResolvedValue(json(200, body)), 's1')).rejects.toThrow(/indicadores inválidos/);
  });

  it('rejeita relatório e pedidos fora do contrato', async () => {
    await expect(getReport(vi.fn().mockResolvedValue(json(200, report('outro'))), 's1')).rejects.toThrow(/relatório inválido/);
    await expect(getReport(vi.fn().mockResolvedValue(json(200, { ...report('s1'), participants: [{ participationId: 'x' }] })), 's1')).rejects.toThrow(/relatório inválido/);
    await expect(listPendingRequests(vi.fn().mockResolvedValue(json(200, [pendingRequest('outro', 'r1')])), 's1')).rejects.toThrow(/pedidos inválida/);
    await expect(listPendingRequests(vi.fn().mockResolvedValue(json(200, { items: [] })), 's1')).rejects.toThrow(/pedidos inválida/);
  });

  it.each([
    [401, /sessão/], [403, /permissão/], [404, /não encontrado/i], [500, /Não foi possível carregar os indicadores/],
  ])('traduz o status %s sem expor detalhes internos', async (status, message) => {
    const error = await getIndicators(vi.fn().mockResolvedValue(json(status, { message: 'SQLSTATE interno' })), 's1').catch((e: Error) => e);
    expect((error as Error).message).toMatch(message);
    expect((error as Error).message).not.toMatch(/SQLSTATE/);
  });

  it('informa falha de rede', async () => {
    await expect(getReport(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')), 's1')).rejects.toThrow(/comunicar/);
  });

  it('envia a decisão e valida a resposta', async () => {
    const request = vi.fn().mockResolvedValue(json(201, { id: 'r1', status: 'Aprovada', decidedAt: '2026-12-05T12:00:00.000Z' }));
    await expect(decideRequest(request, 's1', 'r1', 'Aprovada')).resolves.toEqual({ id: 'r1', status: 'Aprovada', decidedAt: '2026-12-05T12:00:00.000Z' });
    expect(request).toHaveBeenCalledWith('/studies/s1/requests/r1/decision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'Aprovada' }) });
    await expect(decideRequest(vi.fn().mockResolvedValue(json(200, { id: 'r1', status: 'Pendente', decidedAt: 'x' })), 's1', 'r1', 'Recusada')).rejects.toThrow(/decisão inválida/);
  });

  it.each([[409, 'Pedido já processado.'], [422, 'Decisão inválida para este pedido.'], [400, 'Dados inválidos.']])('mostra a mensagem de negócio do servidor no status %s', async (status, message) => {
    const error = await decideRequest(vi.fn().mockResolvedValue(json(status, { message })), 's1', 'r1', 'Aprovada').catch((e: Error & { status?: number }) => e) as Error & { status?: number };
    expect(error.message).toBe(message);
    expect(error.status).toBe(status);
  });

  it('aceita o formato de erro do contrato (mensagem + codigo)', async () => {
    const error = await decideRequest(vi.fn().mockResolvedValue(json(422, { codigo: 'PEDIDO_INVALIDO', mensagem: 'Pedido não pode ser decidido.' })), 's1', 'r1', 'Aprovada').catch((e: Error & { code?: string }) => e) as Error & { code?: string };
    expect(error.message).toBe('Pedido não pode ser decidido.');
    expect(error.code).toBe('PEDIDO_INVALIDO');
  });

  it('mostra 403 de permissão sem usar texto do servidor', async () => {
    const error = await decideRequest(vi.fn().mockResolvedValue(json(403, { message: 'detalhe interno' })), 's1', 'r1', 'Aprovada').catch((e: Error) => e);
    expect((error as Error).message).toBe('Você não tem permissão para acessar este estudo.');
  });
});

describe('reconciliação painel × relatório (S4-W2-04)', () => {
  it('lista as divergências e fica vazia quando coincidem', () => {
    expect(reconcile(indicators('s1'), report('s1'))).toEqual([]);
    expect(reconcile(indicators('s1', { included: 5, dropoutRate: 20 }), report('s1'))).toEqual(['incluídos: painel 5, relatório 4', 'taxa de desistência: painel 20, relatório 25']);
  });
});

describe('dados simulados (VITE_MONITORING_MOCK)', () => {
  beforeEach(() => monitoringMock.reset());

  it.each(['mock-sono', 'mock-pressao'])('painel e relatório do estudo %s coincidem', (studyId) => {
    expect(reconcile(monitoringMock.indicators(studyId), monitoringMock.report(studyId))).toEqual([]);
  });

  it('usa dois estudos distintos e um deles vazio', () => {
    expect(monitoringMock.indicators('mock-sono')).not.toEqual(monitoringMock.indicators('mock-pressao'));
    expect(monitoringMock.indicators('mock-pressao')).toMatchObject({ candidates: 0, included: 0, visitsRealized: 0, visitsPending: 0, dropoutRate: 0 });
    expect(monitoringMock.report('mock-pressao').participants).toEqual([]);
  });

  it('decide um pedido uma única vez e recusa o reenvio com 409', () => {
    expect(monitoringMock.pending('mock-sono')).toHaveLength(2);
    expect(monitoringMock.decide('mock-sono', 'rq-1', 'Aprovada').status).toBe('Aprovada');
    expect(monitoringMock.pending('mock-sono').map((item) => item.id)).toEqual(['rq-2']);
    expect(() => monitoringMock.decide('mock-sono', 'rq-1', 'Aprovada')).toThrow(/já foi processado/);
  });
});

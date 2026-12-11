import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decideRequest, getIndicators, getReport, listPendingRequests, MONITORING_PATHS, reconcile, type PendingRequest } from './monitoringApi';
import { monitoringMock } from './monitoringMock';
import { dashboardWire, emptyReportWire, indicators, json, report, reportWire, rescheduleWire, withdrawalWire } from './testData';

const reschedule: PendingRequest = { key: 'reagendamento:81', id: '81', kind: 'Reagendamento', studyId: 's1', participationId: null, scheduledVisitId: '42', participantName: null, visitName: null, currentDate: '2026-12-04', suggestedDate: '2026-12-07', requestedAt: null, reason: 'Conflito de horário' };
const withdrawal: PendingRequest = { key: 'retirada:91', id: '91', kind: 'Retirada', studyId: 's1', participationId: '27', scheduledVisitId: null, participantName: null, visitName: null, currentDate: null, suggestedDate: null, requestedAt: '2026-12-02T13:30:00Z', reason: null };

describe('contrato do monitoramento (RF19–RF22)', () => {
  it('consulta painel e relatório nas rotas do contrato, com codificação do id', async () => {
    const request = vi.fn().mockResolvedValueOnce(json(200, dashboardWire('a/b'))).mockResolvedValueOnce(json(200, reportWire('a/b')));
    const signal = new AbortController().signal;
    await expect(getIndicators(request, 'a/b', signal)).resolves.toEqual(indicators('a/b'));
    await expect(getReport(request, 'a/b', signal)).resolves.toEqual(report('a/b'));
    expect(request.mock.calls.map(([path]) => path)).toEqual(['/studies/a%2Fb/dashboard', '/studies/a%2Fb/report']);
    expect(request).toHaveBeenCalledWith('/studies/a%2Fb/dashboard', { signal });
  });

  it('aceita identificador numérico no painel e taxa nula sem participantes incluídos', async () => {
    const body = dashboardWire('5', { studyId: 5, includedCount: 0, withdrawalRatePercent: null });
    await expect(getIndicators(vi.fn().mockResolvedValue(json(200, body)), '5')).resolves.toMatchObject({ studyId: '5', included: 0, dropoutRate: null });
    await expect(getReport(vi.fn().mockResolvedValue(json(200, emptyReportWire('5'))), '5')).resolves.toMatchObject({ studyTitle: 'Pressão arterial', recruitment: [], visits: [] });
  });

  it.each([
    ['painel de outro estudo', dashboardWire('outro')],
    ['taxa acima de 100', dashboardWire('s1', { withdrawalRatePercent: 120 })],
    ['taxa ausente', dashboardWire('s1', { withdrawalRatePercent: undefined })],
    ['contagem negativa', dashboardWire('s1', { candidateCount: -1 })],
    ['contagem decimal', dashboardWire('s1', { includedCount: 1.5 })],
    ['campo ausente', { studyId: 's1', candidateCount: 1 }],
  ])('rejeita %s', async (_label, body) => {
    await expect(getIndicators(vi.fn().mockResolvedValue(json(200, body)), 's1')).rejects.toThrow(/indicadores inválidos/);
  });

  it('rejeita relatório fora do contrato', async () => {
    const bad = [
      reportWire('outro'),
      reportWire('s1', 'X', { generatedAt: '' }),
      reportWire('s1', 'X', { recruitment: [{ status: 'Incluído' }] }),
      reportWire('s1', 'X', { visits: 'nada' }),
      reportWire('s1', 'X', { summary: { candidateCount: 1 } }),
    ];
    for (const body of bad) await expect(getReport(vi.fn().mockResolvedValue(json(200, body)), 's1')).rejects.toThrow(/relatório inválido/);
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
});

describe('pedidos pendentes (RF19/RF20)', () => {
  it('reúne reagendamentos e retiradas das duas rotas, aceitando ids numéricos', async () => {
    const request = vi.fn(async (path: string) => json(200, path.includes('reschedule') ? [rescheduleWire(81, { participantName: 'Bianca Oliveira', visitName: '3. Retorno', participationId: 11 })] : [withdrawalWire(91, { reason: 'Mudança de cidade' })]));
    const signal = new AbortController().signal;
    const items = await listPendingRequests(request, 's1', signal);
    expect(request.mock.calls.map(([path]) => path)).toEqual([MONITORING_PATHS.rescheduleRequests('s1'), MONITORING_PATHS.withdrawalRequests('s1')]);
    expect(MONITORING_PATHS.rescheduleRequests('s1')).toBe('/studies/s1/reschedule-requests?status=Pendente');
    expect(MONITORING_PATHS.withdrawalRequests('s1')).toBe('/studies/s1/withdrawal-requests?status=Pendente');
    expect(items).toEqual([
      { ...reschedule, participationId: '11', participantName: 'Bianca Oliveira', visitName: '3. Retorno' },
      { ...withdrawal, reason: 'Mudança de cidade' },
    ]);
  });

  it('aceita reagendamento sem data sugerida (suggestedDate nula, como no DTO do backend)', async () => {
    const request = vi.fn(async (path: string) => json(200, path.includes('reschedule') ? [rescheduleWire(81, { suggestedDate: null })] : []));
    await expect(listPendingRequests(request, 's1')).resolves.toEqual([{ ...reschedule, suggestedDate: null }]);
  });

  it('devolve lista vazia, ignora pedidos que não estão pendentes e rejeita formatos inválidos', async () => {
    await expect(listPendingRequests(vi.fn().mockResolvedValue(json(200, [])), 's1')).resolves.toEqual([]);
    const mixed = vi.fn(async (path: string) => json(200, path.includes('reschedule') ? [rescheduleWire(1, { requestStatus: 'Aceita' }), rescheduleWire(2)] : []));
    await expect(listPendingRequests(mixed, 's1')).resolves.toHaveLength(1);
    await expect(listPendingRequests(vi.fn().mockResolvedValue(json(200, { items: [] })), 's1')).rejects.toThrow(/pedidos inválida/);
    await expect(listPendingRequests(vi.fn().mockResolvedValue(json(200, [{ requestId: 1 }])), 's1')).rejects.toThrow(/pedidos inválida/);
    await expect(listPendingRequests(vi.fn().mockResolvedValue(json(200, [rescheduleWire(1, { studyId: 'outro' })])), 's1')).rejects.toThrow(/pedidos inválida/);
  });

  it('propaga o erro de uma das listas', async () => {
    const request = vi.fn(async (path: string) => path.includes('withdrawal') ? json(403, { message: 'x' }) : json(200, []));
    await expect(listPendingRequests(request, 's1')).rejects.toThrow('Você não tem permissão para acessar este estudo.');
  });

  it('aceita ou recusa um reagendamento por PATCH e valida a resposta', async () => {
    const request = vi.fn().mockResolvedValue(json(200, { requestId: 81, scheduledVisitId: 42, requestStatus: 'Aceita', scheduledDate: '2026-12-07' }));
    await expect(decideRequest(request, reschedule, 'Aceitar')).resolves.toEqual({ id: '81', status: 'Aceita' });
    expect(request).toHaveBeenCalledWith('/studies/s1/reschedule-requests/81', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Aceita' }) });
    const refuse = vi.fn().mockResolvedValue(json(200, { requestId: 81, requestStatus: 'Recusada' }));
    await expect(decideRequest(refuse, reschedule, 'Recusar')).resolves.toEqual({ id: '81', status: 'Recusada' });
    expect(JSON.parse(refuse.mock.calls[0][1].body)).toEqual({ status: 'Recusada' });
    await expect(decideRequest(vi.fn().mockResolvedValue(json(200, { requestId: 81, requestStatus: 'Pendente' })), reschedule, 'Aceitar')).rejects.toThrow(/decisão inválida/);
    await expect(decideRequest(vi.fn().mockResolvedValue(json(200, { requestId: 99, requestStatus: 'Aceita' })), reschedule, 'Aceitar')).rejects.toThrow(/decisão inválida/);
  });

  it('efetiva uma retirada por PUT sem corpo e não permite recusar', async () => {
    const request = vi.fn().mockResolvedValue(json(200, { requestId: 91, requestStatus: 'Efetivada', participationStatus: 'Retirado' }));
    await expect(decideRequest(request, withdrawal, 'Efetivar')).resolves.toEqual({ id: '91', status: 'Efetivada' });
    expect(request).toHaveBeenCalledWith('/studies/s1/withdrawal-requests/91/completion', { method: 'PUT' });
    await expect(decideRequest(request, withdrawal, 'Recusar')).rejects.toThrow(/efetivadas/);
    await expect(decideRequest(request, reschedule, 'Efetivar')).rejects.toThrow(/aceitos ou recusados/);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('aceita a retirada encerrada pela retirada direta RF16 como resultado final (DV-04)', async () => {
    const request = vi.fn().mockResolvedValue(json(200, { requestId: 91, requestStatus: 'Encerrada por retirada direta', participationStatus: 'Retirado' }));
    await expect(decideRequest(request, withdrawal, 'Efetivar')).resolves.toEqual({ id: '91', status: 'Encerrada por retirada direta' });
    const reschedulePatch = vi.fn().mockResolvedValue(json(200, { requestId: 81, requestStatus: 'Encerrada por retirada direta' }));
    await expect(decideRequest(reschedulePatch, reschedule, 'Aceitar')).rejects.toThrow(/decisão inválida/);
  });

  it.each([[409, 'Pedido já processado.'], [422, 'Decisão inválida para este pedido.'], [400, 'Dados inválidos.']])('mostra a mensagem de negócio do servidor no status %s', async (status, message) => {
    const error = await decideRequest(vi.fn().mockResolvedValue(json(status, { message })), reschedule, 'Aceitar').catch((e: Error & { status?: number }) => e) as Error & { status?: number };
    expect(error.message).toBe(message);
    expect(error.status).toBe(status);
  });

  it('aceita o formato de erro do contrato (mensagem + codigo)', async () => {
    const error = await decideRequest(vi.fn().mockResolvedValue(json(422, { codigo: 'PEDIDO_INVALIDO', mensagem: 'Pedido não pode ser decidido.' })), withdrawal, 'Efetivar').catch((e: Error & { code?: string }) => e) as Error & { code?: string };
    expect(error.message).toBe('Pedido não pode ser decidido.');
    expect(error.code).toBe('PEDIDO_INVALIDO');
  });

  it('mostra 403 de permissão sem usar texto do servidor', async () => {
    const error = await decideRequest(vi.fn().mockResolvedValue(json(403, { message: 'detalhe interno' })), reschedule, 'Aceitar').catch((e: Error) => e);
    expect((error as Error).message).toBe('Você não tem permissão para acessar este estudo.');
  });
});

describe('reconciliação painel × relatório (S4-W2-04)', () => {
  it('lista as divergências e fica vazia quando coincidem', () => {
    expect(reconcile(indicators('s1'), report('s1'))).toEqual([]);
    expect(reconcile(indicators('s1', { included: 5, dropoutRate: 20 }), report('s1'))).toEqual(['incluídos: painel 5, relatório 4', 'taxa de retirada: painel 20, relatório 25']);
  });

  it('aponta quando os grupos de recrutamento não somam os candidatos', () => {
    const broken = { ...report('s1'), recruitment: [{ status: 'Incluído', count: 4 }] };
    expect(reconcile(indicators('s1'), broken)).toEqual(['recrutamento: grupos somam 4, candidatos 9']);
  });
});

describe('dados simulados (VITE_MONITORING_MOCK)', () => {
  beforeEach(() => monitoringMock.reset());

  it.each(['mock-sono', 'mock-pressao'])('painel e relatório do estudo %s coincidem', (studyId) => {
    expect(reconcile(monitoringMock.indicators(studyId), monitoringMock.report(studyId))).toEqual([]);
  });

  it('usa dois estudos distintos e um deles vazio, com taxa nula', () => {
    expect(monitoringMock.indicators('mock-sono')).not.toEqual(monitoringMock.indicators('mock-pressao'));
    expect(monitoringMock.indicators('mock-pressao')).toMatchObject({ candidates: 0, included: 0, visitsRealized: 0, visitsPending: 0, dropoutRate: null });
    expect(monitoringMock.report('mock-pressao').recruitment).toEqual([]);
  });

  it('decide um pedido uma única vez e recusa o reenvio com 409', () => {
    expect(monitoringMock.pending('mock-sono')).toHaveLength(2);
    expect(monitoringMock.decide('mock-sono', 'Reagendamento', 'rq-1', 'Aceitar').status).toBe('Aceita');
    expect(monitoringMock.pending('mock-sono').map((item) => item.id)).toEqual(['rq-2']);
    expect(() => monitoringMock.decide('mock-sono', 'Reagendamento', 'rq-1', 'Aceitar')).toThrow(/já foi processado/);
    expect(monitoringMock.decide('mock-sono', 'Retirada', 'rq-2', 'Efetivar').status).toBe('Efetivada');
  });
});

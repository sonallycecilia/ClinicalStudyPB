import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IndicatorsPanel } from './IndicatorsPanel';
import { dashboardWire, json } from './testData';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request, user: { role: 'Coordenador' } }) }));

const card = (title: string) => (screen.getByText(title).closest('article') as HTMLElement).querySelector('strong')!.textContent;
beforeEach(() => { request.mockReset(); });
afterEach(cleanup);

describe('IndicatorsPanel — seis indicadores (S4-W2-01)', () => {
  it('mostra carregamento e depois os seis indicadores do estudo', async () => {
    request.mockResolvedValue(json(200, dashboardWire('s1')));
    render(<IndicatorsPanel studyId="s1" />);
    expect(screen.getByText('Consultando indicadores…')).toBeTruthy();
    await screen.findByText('Candidatos cadastrados');
    expect(screen.getAllByRole('article')).toHaveLength(6);
    expect(card('Candidatos cadastrados')).toBe('09');
    expect(card('Participantes já incluídos')).toBe('04');
    expect(card('Vagas disponíveis')).toBe('06');
    expect(card('Visitas realizadas')).toBe('07');
    expect(card('Visitas pendentes de registro')).toBe('02');
    expect(card('Taxa de retirada')).toBe('25,0%');
    expect(request).toHaveBeenCalledWith('/studies/s1/dashboard', { signal: expect.any(AbortSignal) });
    expect(screen.queryByText(/ainda não possui registros/)).toBeNull();
  });

  it('formata a taxa com uma casa decimal no padrão brasileiro', async () => {
    request.mockResolvedValue(json(200, dashboardWire('s1', { withdrawalRatePercent: 12.5 })));
    render(<IndicatorsPanel studyId="s1" />);
    await screen.findByText('Taxa de retirada');
    expect(card('Taxa de retirada')).toBe('12,5%');
  });

  it('informa estudo sem registros e mantém os indicadores zerados', async () => {
    request.mockResolvedValue(json(200, dashboardWire('s1', { candidateCount: 0, includedCount: 0, completedVisitCount: 0, pendingVisitCount: 0, withdrawalRatePercent: null })));
    render(<IndicatorsPanel studyId="s1" />);
    expect(await screen.findByText('Este estudo ainda não possui registros de candidatos, inclusões ou visitas.')).toBeTruthy();
    expect(card('Candidatos cadastrados')).toBe('00');
    expect(card('Taxa de retirada')).toBe('Sem participantes incluídos');
  });

  it('mostra erro recuperável e carrega ao tentar novamente', async () => {
    request.mockResolvedValueOnce(json(500, null)).mockResolvedValueOnce(json(200, dashboardWire('s1')));
    render(<IndicatorsPanel studyId="s1" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os indicadores.');
    expect(screen.queryByText('Candidatos cadastrados')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await screen.findByText('Candidatos cadastrados');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('mostra recusa de permissão sem dados fictícios', async () => {
    request.mockResolvedValue(json(403, { message: 'x' }));
    render(<IndicatorsPanel studyId="s1" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Você não tem permissão para acessar este estudo.');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('avisa o hospedeiro uma única vez quando o acesso ao estudo é negado (vínculo revogado)', async () => {
    request.mockResolvedValue(json(403, { message: 'x' }));
    const onAccessDenied = vi.fn();
    render(<IndicatorsPanel studyId="s1" onAccessDenied={onAccessDenied} />);
    await screen.findByRole('alert');
    expect(onAccessDenied).toHaveBeenCalledTimes(1);
    expect(onAccessDenied).toHaveBeenCalledWith('s1');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await screen.findByRole('alert');
    expect(request).toHaveBeenCalledTimes(2);
    expect(onAccessDenied).toHaveBeenCalledTimes(1);
  });

  it('não trata falha de servidor como revogação de acesso', async () => {
    request.mockResolvedValue(json(500, { message: 'x' }));
    const onAccessDenied = vi.fn();
    render(<IndicatorsPanel studyId="s1" onAccessDenied={onAccessDenied} />);
    await screen.findByRole('alert');
    expect(onAccessDenied).not.toHaveBeenCalled();
  });

  it('troca de estudo consulta o novo estudo e exibe os dados dele', async () => {
    request.mockImplementation(async (path?: string) => (path ?? '').includes('/s2/')
      ? json(200, dashboardWire('s2', { candidateCount: 1, includedCount: 0, availableSlots: 3, completedVisitCount: 0, pendingVisitCount: 0, withdrawalRatePercent: null }))
      : json(200, dashboardWire('s1')));
    const { rerender } = render(<IndicatorsPanel studyId="s1" />);
    await screen.findByText('Candidatos cadastrados');
    expect(card('Candidatos cadastrados')).toBe('09');
    rerender(<IndicatorsPanel studyId="s2" />);
    await vi.waitFor(() => expect(card('Candidatos cadastrados')).toBe('01'));
    expect(card('Vagas disponíveis')).toBe('03');
  });

  it('descarta a resposta atrasada do estudo anterior', async () => {
    let releaseFirst!: (response: Response) => void;
    request.mockImplementationOnce(() => new Promise<Response>((resolve) => { releaseFirst = resolve; }))
      .mockResolvedValueOnce(json(200, dashboardWire('s2', { candidateCount: 2 })));
    const { rerender } = render(<IndicatorsPanel studyId="s1" />);
    rerender(<IndicatorsPanel studyId="s2" />);
    await vi.waitFor(() => expect(card('Candidatos cadastrados')).toBe('02'));
    releaseFirst(json(200, dashboardWire('s1', { candidateCount: 9 })));
    await Promise.resolve();
    expect(card('Candidatos cadastrados')).toBe('02');
  });

  it('pede a seleção de um estudo quando nenhum foi escolhido', () => {
    render(<IndicatorsPanel studyId="" />);
    expect(screen.getByText('Selecione um estudo para ver os indicadores.')).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
});

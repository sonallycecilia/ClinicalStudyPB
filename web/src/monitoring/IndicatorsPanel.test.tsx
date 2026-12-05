import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IndicatorsPanel } from './IndicatorsPanel';
import { indicators, json } from './testData';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request, user: { role: 'Coordenador' } }) }));

const card = (title: string) => (screen.getByText(title).closest('article') as HTMLElement).querySelector('strong')!.textContent;
beforeEach(() => request.mockReset());
afterEach(cleanup);

describe('IndicatorsPanel — seis indicadores (S4-W2-01)', () => {
  it('mostra carregamento e depois os seis indicadores do estudo', async () => {
    request.mockResolvedValue(json(200, indicators('s1')));
    render(<IndicatorsPanel studyId="s1" />);
    expect(screen.getByText('Consultando indicadores…')).toBeTruthy();
    await screen.findByText('Candidatos');
    expect(screen.getAllByRole('article')).toHaveLength(6);
    expect(card('Candidatos')).toBe('09');
    expect(card('Incluídos')).toBe('04');
    expect(card('Vagas disponíveis')).toBe('06');
    expect(card('Visitas realizadas')).toBe('07');
    expect(card('Visitas pendentes')).toBe('02');
    expect(card('Taxa de desistência')).toBe('25%');
    expect(request).toHaveBeenCalledWith('/studies/s1/indicators', { signal: expect.any(AbortSignal) });
    expect(screen.queryByText(/ainda não possui registros/)).toBeNull();
  });

  it('formata taxa fracionária no padrão brasileiro', async () => {
    request.mockResolvedValue(json(200, indicators('s1', { dropoutRate: 12.5 })));
    render(<IndicatorsPanel studyId="s1" />);
    await screen.findByText('Taxa de desistência');
    expect(card('Taxa de desistência')).toBe('12,5%');
  });

  it('informa estudo sem registros e mantém os indicadores zerados', async () => {
    request.mockResolvedValue(json(200, indicators('s1', { candidates: 0, included: 0, visitsRealized: 0, visitsPending: 0, dropoutRate: 0 })));
    render(<IndicatorsPanel studyId="s1" />);
    expect(await screen.findByText('Este estudo ainda não possui registros de candidatos, inclusões ou visitas.')).toBeTruthy();
    expect(card('Candidatos')).toBe('00');
    expect(card('Taxa de desistência')).toBe('0%');
  });

  it('mostra erro recuperável e carrega ao tentar novamente', async () => {
    request.mockResolvedValueOnce(json(500, null)).mockResolvedValueOnce(json(200, indicators('s1')));
    render(<IndicatorsPanel studyId="s1" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os indicadores.');
    expect(screen.queryByText('Candidatos')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await screen.findByText('Candidatos');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('mostra recusa de permissão sem dados fictícios', async () => {
    request.mockResolvedValue(json(403, { message: 'x' }));
    render(<IndicatorsPanel studyId="s1" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Você não tem permissão para acessar este estudo.');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('troca de estudo consulta o novo estudo e exibe os dados dele', async () => {
    request.mockImplementation(async (path?: string) => (path ?? '').includes('/s2/')
      ? json(200, indicators('s2', { candidates: 1, included: 0, vacancies: 3, visitsRealized: 0, visitsPending: 0, dropoutRate: 0 }))
      : json(200, indicators('s1')));
    const { rerender } = render(<IndicatorsPanel studyId="s1" />);
    await screen.findByText('Candidatos');
    expect(card('Candidatos')).toBe('09');
    rerender(<IndicatorsPanel studyId="s2" />);
    await vi.waitFor(() => expect(card('Candidatos')).toBe('01'));
    expect(card('Vagas disponíveis')).toBe('03');
  });

  it('descarta a resposta atrasada do estudo anterior', async () => {
    let releaseFirst!: (response: Response) => void;
    request.mockImplementationOnce(() => new Promise<Response>((resolve) => { releaseFirst = resolve; }))
      .mockResolvedValueOnce(json(200, indicators('s2', { candidates: 2 })));
    const { rerender } = render(<IndicatorsPanel studyId="s1" />);
    rerender(<IndicatorsPanel studyId="s2" />);
    await vi.waitFor(() => expect(card('Candidatos')).toBe('02'));
    releaseFirst(json(200, indicators('s1', { candidates: 9 })));
    await Promise.resolve();
    expect(card('Candidatos')).toBe('02');
  });

  it('pede a seleção de um estudo quando nenhum foi escolhido', () => {
    render(<IndicatorsPanel studyId="" />);
    expect(screen.getByText('Selecione um estudo para ver os indicadores.')).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
});

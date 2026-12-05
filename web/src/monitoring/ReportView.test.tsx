import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ReportView, reportTitle } from './ReportView';
import { json, report } from './testData';

const { request, session } = vi.hoisted(() => ({ request: vi.fn(), session: { role: 'Coordenador' } }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request, user: { role: session.role } }) }));

const followUp = [{ id: 's1', title: 'Qualidade do sono', status: 'execução' }, { id: 's2', title: 'Pressão arterial', status: 'encerrado' }];
function Where() { const l = useLocation(); return <output aria-label="URL">{l.search}</output>; }
const renderView = (search = '') => render(<MemoryRouter initialEntries={[`/relatorios${search}`]}><ReportView /><Where /></MemoryRouter>);
function api(overrides: (path: string) => Response | undefined = () => undefined) {
  request.mockImplementation(async (path: string) => {
    const custom = overrides(path);
    if (custom) return custom;
    if (path === '/studies/acompanhamento') return json(200, followUp);
    if (path === '/studies/s1/report') return json(200, report('s1'));
    if (path === '/studies/s2/report') return json(200, report('s2', 'Pressão arterial', { status: 'encerrado', participants: [], summary: { candidates: 0, included: 0, vacancies: 20, withdrawn: 0, dropoutRate: 0, visitsScheduled: 0, visitsRealized: 0, visitsPending: 0, visitsAbsent: 0 } }));
    throw new Error(`Requisição inesperada: ${path}`);
  });
}
beforeEach(() => { request.mockReset(); session.role = 'Coordenador'; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ReportView — relatório por estudo (S4-W2-02)', () => {
  it('mostra título, estudo, totais e detalhe por participante', async () => {
    api();
    renderView();
    expect(await screen.findByRole('heading', { name: 'Relatório do estudo — Qualidade do sono' })).toBeTruthy();
    const summary = screen.getByRole('table', { name: 'Resumo do estudo' });
    const total = (label: string) => within(summary).getByRole('rowheader', { name: label }).closest('tr')!.querySelector('td')!.textContent;
    expect(total('Candidatos')).toBe('9');
    expect(total('Incluídos')).toBe('4');
    expect(total('Taxa de desistência')).toBe('25%');
    expect(total('Visitas realizadas')).toBe('7');
    expect(screen.getByText(/Situação do estudo:/).textContent).toContain('execução');
    const detail = screen.getByRole('table', { name: 'Detalhe dos participantes' });
    expect(within(detail).getAllByRole('row')).toHaveLength(3);
    expect(within(detail).getByText('Bianca Oliveira')).toBeTruthy();
    expect(within(detail).getByText('03/11/2026')).toBeTruthy();
    expect(reportTitle({ studyTitle: 'X' })).toBe('Relatório do estudo — X');
  });

  it('imprime pelo navegador somente com o relatório carregado', async () => {
    api();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    renderView();
    const button = screen.getByRole('button', { name: 'Imprimir relatório' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await screen.findByRole('heading', { name: /Relatório do estudo/ });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(print).toHaveBeenCalledOnce();
  });

  it('troca de estudo atualiza a URL e o relatório, inclusive estudo vazio e encerrado', async () => {
    api();
    renderView();
    await screen.findByRole('heading', { name: 'Relatório do estudo — Qualidade do sono' });
    fireEvent.change(screen.getByLabelText('Estudo'), { target: { value: 's2' } });
    expect(await screen.findByRole('heading', { name: 'Relatório do estudo — Pressão arterial' })).toBeTruthy();
    expect(screen.getByLabelText('URL').textContent).toBe('?studyId=s2');
    expect(screen.getByText('Nenhum participante incluído neste estudo.')).toBeTruthy();
    expect(screen.queryByText('Bianca Oliveira')).toBeNull();
    expect(within(screen.getByLabelText('Estudo')).getByRole('option', { name: 'Pressão arterial (encerrado)' })).toBeTruthy();
  });

  it('abre direto no estudo pedido na URL e ignora estudo desconhecido', async () => {
    api();
    renderView('?studyId=s2');
    expect(await screen.findByRole('heading', { name: 'Relatório do estudo — Pressão arterial' })).toBeTruthy();
    cleanup();
    renderView('?studyId=nao-existe');
    expect(await screen.findByRole('heading', { name: 'Relatório do estudo — Qualidade do sono' })).toBeTruthy();
  });

  it('mostra erro do relatório e permite tentar novamente', async () => {
    let fail = true;
    api((path) => path === '/studies/s1/report' && fail ? json(500, null) : undefined);
    renderView();
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar o relatório.');
    expect((screen.getByRole('button', { name: 'Imprimir relatório' }) as HTMLButtonElement).disabled).toBe(true);
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('heading', { name: /Relatório do estudo/ })).toBeTruthy();
  });

  it('mostra falha e ausência de estudos', async () => {
    request.mockResolvedValue(json(500, null));
    renderView();
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar os estudos.');
    cleanup();
    request.mockReset().mockResolvedValue(json(200, []));
    renderView();
    expect(await screen.findByText('Nenhum estudo em andamento para consultar.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Relatório do estudo/ })).toBeNull();
  });

  it('o Pesquisador consulta seus próprios estudos e não os de acompanhamento', async () => {
    session.role = 'Pesquisador';
    request.mockImplementation(async (path: string) => {
      if (path === '/studies') return json(200, [
        { id: 's1', title: 'Qualidade do sono', status: 'execução' }, { id: 'sp', title: 'Em planejamento', status: 'planejamento' },
      ]);
      if (path === '/studies/s1/report') return json(200, report('s1'));
      throw new Error(`Requisição inesperada: ${path}`);
    });
    renderView();
    await screen.findByRole('heading', { name: 'Relatório do estudo — Qualidade do sono' });
    expect(within(screen.getByLabelText('Estudo')).queryByRole('option', { name: 'Em planejamento' })).toBeNull();
    expect(request.mock.calls.some(([path]) => path === '/studies/acompanhamento')).toBe(false);
  });
});

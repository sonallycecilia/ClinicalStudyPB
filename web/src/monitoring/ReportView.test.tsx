import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ReportView, reportTitle } from './ReportView';
import { emptyReportWire, json, reportWire } from './testData';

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
    if (path === '/studies/s1/report') return json(200, reportWire('s1'));
    if (path === '/studies/s2/report') return json(200, emptyReportWire('s2'));
    throw new Error(`Requisição inesperada: ${path}`);
  });
}
beforeEach(() => { request.mockReset(); session.role = 'Coordenador'; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ReportView — relatório por estudo (S4-W2-02)', () => {
  it('mostra título, estudo, totais, recrutamento e visitas por situação', async () => {
    api();
    renderView();
    expect(await screen.findByRole('heading', { name: 'Relatório do estudo — Qualidade do sono' })).toBeTruthy();
    expect(screen.getByText(/Emitido em/).textContent).toContain('02/12/2026');
    const summary = screen.getByRole('table', { name: 'Resumo do estudo' });
    const total = (label: string) => within(summary).getByRole('rowheader', { name: label }).closest('tr')!.querySelector('td')!.textContent;
    expect(total('Candidatos cadastrados')).toBe('9');
    expect(total('Participantes já incluídos')).toBe('4');
    expect(total('Vagas disponíveis')).toBe('6');
    expect(total('Visitas realizadas')).toBe('7');
    expect(total('Visitas pendentes de registro')).toBe('2');
    expect(total('Taxa de retirada')).toBe('25,0%');
    const recruitment = screen.getByRole('table', { name: 'Recrutamento por situação' });
    expect(within(recruitment).getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual(['Incluído4', 'Inelegível3', 'Em avaliação2']);
    const visits = screen.getByRole('table', { name: 'Visitas por situação' });
    expect(within(visits).getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual(['Realizada7', 'Agendada2', 'Ausente1']);
    expect(reportTitle({ studyTitle: 'X' })).toBe('Relatório do estudo — X');
  });

  it('imprime pelo navegador somente com o relatório carregado', async () => {
    api();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    renderView();
    const button = screen.getByRole('button', { name: 'Imprimir / salvar como PDF' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await screen.findByRole('heading', { name: /Relatório do estudo/ });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(print).toHaveBeenCalledOnce();
  });

  it('troca de estudo atualiza a URL e o relatório, inclusive estudo vazio', async () => {
    api();
    renderView();
    await screen.findByRole('heading', { name: 'Relatório do estudo — Qualidade do sono' });
    fireEvent.change(screen.getByLabelText('Estudo'), { target: { value: 's2' } });
    expect(await screen.findByRole('heading', { name: 'Relatório do estudo — Pressão arterial' })).toBeTruthy();
    expect(screen.getByLabelText('URL').textContent).toBe('?studyId=s2');
    expect(screen.getAllByText('Nenhum registro neste estudo.')).toHaveLength(2);
    expect(within(screen.getByRole('table', { name: 'Resumo do estudo' })).getByRole('rowheader', { name: 'Taxa de retirada' }).closest('tr')!.textContent).toContain('Sem participantes incluídos');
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
    expect((screen.getByRole('button', { name: 'Imprimir / salvar como PDF' }) as HTMLButtonElement).disabled).toBe(true);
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
      if (path === '/studies/s1/report') return json(200, reportWire('s1'));
      throw new Error(`Requisição inesperada: ${path}`);
    });
    renderView();
    await screen.findByRole('heading', { name: 'Relatório do estudo — Qualidade do sono' });
    expect(within(screen.getByLabelText('Estudo')).queryByRole('option', { name: 'Em planejamento' })).toBeNull();
    expect(request.mock.calls.some(([path]) => path === '/studies/acompanhamento')).toBe(false);
  });
  it('vínculo revogado com a sessão aberta: descarta o relatório, atualiza a lista de estudos e abre o próximo autorizado', async () => {
    let revoked = false;
    request.mockImplementation(async (path: string) => {
      if (path === '/studies/acompanhamento') return json(200, revoked ? [followUp[1]] : followUp);
      if (path === '/studies/s1/report') { revoked = true; return json(403, { message: 'Acesso negado.' }); }
      if (path === '/studies/s2/report') return json(200, emptyReportWire('s2'));
      throw new Error(`Requisição inesperada: ${path}`);
    });
    renderView('?studyId=s1');
    expect(await screen.findByRole('heading', { name: 'Relatório do estudo — Pressão arterial' })).toBeTruthy();
    expect(screen.queryByText('Relatório do estudo — Qualidade do sono')).toBeNull();
    expect(screen.getByLabelText('URL').textContent).not.toContain('s1');
    expect(request.mock.calls.filter(([path]) => path === '/studies/acompanhamento')).toHaveLength(2);
  });
});

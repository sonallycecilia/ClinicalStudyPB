import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CoordinatorCandidatesPage } from './coordenatorPage';
import { CANDIDATE_STATUSES } from '../candidates/candidatesApi';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ request }) }));

const studies = [{ id: 'study-1', title: 'Sono' }, { id: 'study-2', title: 'Atividade física' }];
const participantAccounts = [{ id: 'participant-1', name: 'Ana Silva', email: 'ana@example.test' }];
const row = { id: 'candidate-1', studyId: 'study-1', name: 'Ana Silva', email: null, status: 'Em avaliação', registeredAt: '2026-11-07 00:30:00.123+00' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
function mockCandidateApi(transport: (path: string, options?: RequestInit) => Response | Promise<Response>) {
  request.mockImplementation(async (path: string, options?: RequestInit) => path === '/users/eligible-participants'
    ? json(participantAccounts)
    : transport(path, options));
}
function renderPage(studyId = 'study-1') { return render(<MemoryRouter initialEntries={[`/?studyId=${studyId}`]}><CoordinatorCandidatesPage /></MemoryRouter>); }
async function selectStudy(id: string) {
  await screen.findByRole('option', { name: 'Sono' });
  fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por estudo' }), { target: { value: id } });
}
async function openForm(studyId = 'study-1') {
  fireEvent.click(screen.getByRole('button', { name: 'Novo candidato' }));
  const dialog = screen.getByRole('dialog', { name: 'Cadastrar candidato' });
  await within(dialog).findByRole('option', { name: 'Sono' });
  await within(dialog).findByRole('option', { name: /Ana Silva/ });
  fireEvent.change(within(dialog).getByLabelText(/Conta participante/), { target: { value: 'participant-1' } });
  fireEvent.change(within(dialog).getByLabelText(/Nome completo/), { target: { value: '  Ana Silva  ' } });
  fireEvent.change(within(dialog).getByLabelText(/^Estudo/), { target: { value: studyId } });
  return dialog;
}
beforeEach(() => request.mockReset());
afterEach(cleanup);

describe('RF08 — telas com o adaptador HTTP real e transporte autenticado simulado', () => {
  it.each(['study-1', 'study-2'])('confirma somente após HTTP de sucesso, bloqueia duplicatas e recupera o cadastro após remontar no estudo %s', async (studyId) => {
    let finish!: (response: Response) => void;
    let persisted = false;
    mockCandidateApi(async (path: string, options?: RequestInit) => {
      if (path === '/studies/disponiveis-recrutamento') return json(studies);
      if (options?.method === 'POST') return new Promise<Response>((resolve) => { finish = resolve; });
      return json(persisted && path === `/studies/${studyId}/candidates` ? [{ ...row, studyId }] : []);
    });
    const view = renderPage(studyId);
    await selectStudy(studyId);
    await screen.findByText('O estudo selecionado não possui candidatos cadastrados.');
    const dialog = await openForm(studyId);
    const form = within(dialog).getByRole('form');
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(within(dialog).getByRole('button', { name: 'Cadastrando…' }).hasAttribute('disabled')).toBe(true);
    expect(form.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.mouseDown(dialog.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Cadastrar candidato' })).toBe(dialog);
    expect(within(dialog).queryByText('Candidato cadastrado com sucesso.')).toBeNull();
    expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
    expect(request).toHaveBeenCalledWith(`/studies/${studyId}/candidates`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_usuario: 'participant-1', name: 'Ana Silva', email: 'ana@example.test' }),
    });
    persisted = true;
    await act(async () => finish(json({ ...row, studyId }, 201)));
    await screen.findByText('Candidato cadastrado com sucesso!');
    expect(screen.queryByRole('dialog')).toBeNull();
    const table = screen.getByRole('table', { name: 'Candidatos do estudo' });
    const candidate = await within(table).findByRole('row', { name: /Ana Silva/ });
    expect(within(candidate).getByText('07/11/2026')).toBeTruthy();
    expect(within(candidate).getByText(studies.find((study) => study.id === studyId)!.title)).toBeTruthy();
    expect((screen.getByRole('combobox', { name: 'Filtrar por estudo' }) as HTMLSelectElement).value).toBe(studyId);
    expect(request.mock.calls.filter(([path, options]) => path === `/studies/${studyId}/candidates` && !options?.method)).toHaveLength(2);
    expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
    expect(request.mock.calls.some(([path]) => /\/include|\/participants|\/consents|\/eligibility-assessments/.test(path))).toBe(false);
    expect(screen.queryByRole('button', { name: 'Voltar à listagem' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Ana Silva')).toBeTruthy();
    view.unmount();
    renderPage(studyId);
    const reloaded = await screen.findByRole('row', { name: /Ana Silva/ });
    expect(within(reloaded).getByText(studies.find((study) => study.id === studyId)!.title)).toBeTruthy();
    expect(request.mock.calls.filter(([path, options]) => path === `/studies/${studyId}/candidates` && !options?.method)).toHaveLength(3);
    expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
    expect(screen.queryByText('Candidato cadastrado com sucesso!')).toBeNull();
  });

  it('impede campos inválidos antes de chamar o POST', async () => {
    mockCandidateApi(async () => json(studies));
    renderPage();
    const dialog = await openForm();
    fireEvent.change(within(dialog).getByLabelText(/Nome completo/), { target: { value: '   ' } });
    fireEvent.change(within(dialog).getByLabelText('E-mail (opcional)'), { target: { value: 'invalido' } });
    fireEvent.submit(within(dialog).getByRole('form'));
    expect(within(dialog).getAllByRole('alert')).toHaveLength(2);
    expect(request.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
  });

  it.each([
    [400, 'Confira o e-mail informado.'],
    [401, 'Sua sessão expirou ou é inválida. Entre novamente para continuar.'],
    [403, 'Você não tem permissão para cadastrar ou consultar candidatos neste estudo.'],
    [500, 'Não foi possível concluir a solicitação. Tente novamente.'],
    [0, 'Não foi possível comunicar com o servidor. Tente novamente.'],
  ])('apresenta erro %s sem confirmar cadastro nem recarregar candidatos', async (status, message) => {
    mockCandidateApi(async (path: string, options?: RequestInit) => {
      if (path === '/studies/disponiveis-recrutamento') return json(studies);
      if (options?.method === 'POST') {
        if (status === 0) throw new TypeError('Failed to fetch: SQLSTATE detalhe interno');
        return json({ message: status === 400 ? 'Confira o e-mail informado.' : 'SQLSTATE detalhe interno' }, Number(status));
      }
      return json([]);
    });
    renderPage();
    await selectStudy('study-1');
    await screen.findByText('O estudo selecionado não possui candidatos cadastrados.');
    const dialog = await openForm();
    fireEvent.submit(within(dialog).getByRole('form'));
    expect((await within(dialog).findByRole('alert')).textContent).toBe(message);
    expect(within(dialog).queryByText('Candidato cadastrado com sucesso.')).toBeNull();
    expect(screen.queryByText('Candidato cadastrado com sucesso!')).toBeNull();
    expect(within(dialog).queryByText(/SQLSTATE|Failed to fetch/)).toBeNull();
    expect((within(dialog).getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe('  Ana Silva  ');
    expect((within(dialog).getByRole('button', { name: 'Cadastrar candidato' }) as HTMLButtonElement).disabled).toBe(false);
    expect(request.mock.calls.filter(([path, options]) => path.includes('/candidates') && !options?.method)).toHaveLength(1);
  });

  it('lista e filtra todos os status do backend, sem deduzir consentimento, e formata datas e timestamps', async () => {
    const rows = CANDIDATE_STATUSES.map((status, index) => ({ ...row, id: String(index), name: `Pessoa ${index}`, status,
      registeredAt: index === 0 ? '2026-10-16' : index === 1 ? '2026-11-07T00:30:00.000Z' : row.registeredAt }));
    mockCandidateApi(async (path: string) => json(path === '/studies/disponiveis-recrutamento' ? studies : [...rows, { ...row, studyId: 'other' }]));
    renderPage();
    await selectStudy('study-1');
    const table = screen.getByRole('table', { name: 'Candidatos do estudo' });
    await within(table).findByText('Pessoa 0');
    expect(within(table).getAllByRole('row')).toHaveLength(7);
    expect(within(table).getByText('16/10/2026')).toBeTruthy();
    expect(within(table).getAllByText('07/11/2026')).toHaveLength(5);
    expect(screen.queryByText('Ana Silva')).toBeNull();
    expect(screen.queryByText('Consentimento pendente')).toBeNull();
    for (const [index, status] of CANDIDATE_STATUSES.entries()) {
      fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por status' }), { target: { value: status } });
      expect(within(table).getAllByRole('row')).toHaveLength(2);
      expect(within(table).getByText(`Pessoa ${index}`)).toBeTruthy();
      expect(within(table).getByText(status)).toBeTruthy();
    }
  });

  it.each([401, 403, 500])('mostra falha HTTP %s na listagem e permite nova tentativa', async (status) => {
    let failed = true;
    mockCandidateApi(async (path: string) => path === '/studies/disponiveis-recrutamento'
      ? json(studies) : failed ? json({ message: 'Erro' }, status) : json([row]));
    renderPage();
    await selectStudy('study-1');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(status === 401 ? 'Sua sessão expirou' : status === 403 ? 'Você não tem permissão' : 'Não foi possível concluir');
    expect(screen.queryByText('O estudo selecionado não possui candidatos cadastrados.')).toBeNull();
    failed = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Tentar novamente' }));
    await screen.findByText('Ana Silva');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['sucesso', 'erro'])('ignora resposta HTTP atrasada (%s) depois da troca de estudo', async (outcome) => {
    let finish!: (response: Response) => void;
    let firstSignal: AbortSignal | undefined;
    mockCandidateApi(async (path: string, options?: RequestInit) => {
      if (path === '/studies/disponiveis-recrutamento') return json(studies);
      if (path === '/studies/study-1/candidates') {
        firstSignal = options?.signal ?? undefined;
        return new Promise<Response>((resolve) => { finish = resolve; });
      }
      return json([{ ...row, id: 'candidate-2', studyId: 'study-2', name: 'Bruno Lima' }]);
    });
    renderPage();
    await selectStudy('study-1');
    await waitFor(() => expect(firstSignal).toBeDefined());
    await selectStudy('study-2');
    await screen.findByText('Bruno Lima');
    expect(firstSignal?.aborted).toBe(true);
    await act(async () => finish(outcome === 'sucesso' ? json([row]) : json({}, 500)));
    expect(screen.getByText('Bruno Lima')).toBeTruthy();
    expect(screen.queryByText('Ana Silva')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Vínculo obrigatório com conta participante — estado após falha e após recarregar (S4-W1-05)', () => {
  const accounts = [
    { id: 'participant-1', name: 'Ana Silva', email: 'ana@example.test' },
    { id: 'participant-2', name: 'Bruno Lima', email: 'bruno@example.test' },
  ];
  let eligible: typeof accounts;
  let persisted: typeof row[];
  beforeEach(() => {
    eligible = [...accounts];
    persisted = [];
    request.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === '/users/eligible-participants') return json(eligible);
      if (path === '/studies/disponiveis-recrutamento') return json(studies);
      if (path === '/studies/study-1/candidates' && options?.method === 'POST') {
        const body = JSON.parse(options.body as string) as { id_usuario: string; name: string };
        // A conta foi inativada por outro Admin depois de a lista ser carregada.
        if (!eligible.some((account) => account.id === body.id_usuario)) {
          return json({ message: 'A conta informada não é de um participante ativo.' }, 422);
        }
        if (persisted.some((candidate) => candidate.id === `candidate-${body.id_usuario}`)) {
          return json({ message: 'Esta conta já está vinculada a um candidato neste estudo.' }, 409);
        }
        const created = { ...row, id: `candidate-${body.id_usuario}`, name: body.name };
        persisted.push(created);
        return json(created, 201);
      }
      if (path === '/studies/study-1/candidates') return json(persisted);
      // O beforeEach do arquivo devolve o mock, que o Vitest chama sem argumentos na limpeza.
      return json({ message: 'Rota não simulada.' }, 404);
    });
  });
  const posts = () => request.mock.calls.filter(([, options]) => options?.method === 'POST');
  async function openWith(accountId: string, name: string) {
    fireEvent.click(screen.getByRole('button', { name: 'Novo candidato' }));
    const dialog = screen.getByRole('dialog', { name: 'Cadastrar candidato' });
    await within(dialog).findByRole('option', { name: 'Sono' });
    await within(dialog).findByRole('option', { name: new RegExp(name) });
    fireEvent.change(within(dialog).getByLabelText(/Conta participante/), { target: { value: accountId } });
    fireEvent.change(within(dialog).getByLabelText(/Nome completo/), { target: { value: name } });
    fireEvent.change(within(dialog).getByLabelText(/^Estudo/), { target: { value: 'study-1' } });
    return dialog;
  }

  it('422 de conta inativa: erro no campo da conta, dados preservados e, após recarregar, a conta não é mais oferecida', async () => {
    const view = renderPage();
    await selectStudy('study-1');
    await screen.findByText('O estudo selecionado não possui candidatos cadastrados.');
    const dialog = await openWith('participant-2', 'Bruno Lima');
    eligible = eligible.filter((account) => account.id !== 'participant-2');
    fireEvent.submit(within(dialog).getByRole('form'));

    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toBe('A conta informada não é de um participante ativo.');
    expect(alert.id).toBe('candidate-userId-error');
    const accountField = within(dialog).getByLabelText(/Conta participante/) as HTMLSelectElement;
    expect(accountField.getAttribute('aria-invalid')).toBe('true');
    expect(accountField.value).toBe('participant-2');
    expect((within(dialog).getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe('Bruno Lima');
    expect(screen.queryByText('Candidato cadastrado com sucesso!')).toBeNull();
    expect(screen.getByText('O estudo selecionado não possui candidatos cadastrados.')).toBeTruthy();
    expect(persisted).toHaveLength(0);

    view.unmount();
    renderPage();
    await selectStudy('study-1');
    await screen.findByText('O estudo selecionado não possui candidatos cadastrados.');
    const reopened = await openWith('participant-1', 'Ana Silva');
    expect(within(reopened).queryByRole('option', { name: /Bruno Lima/ })).toBeNull();
    expect(within(reopened).queryByRole('alert')).toBeNull();
    fireEvent.submit(within(reopened).getByRole('form'));
    await screen.findByText('Candidato cadastrado com sucesso!');
    expect(await screen.findByRole('row', { name: /Ana Silva/ })).toBeTruthy();
    expect(posts()).toHaveLength(2);
    expect(persisted.map((candidate) => candidate.name)).toEqual(['Ana Silva']);
  });

  it('409 de conta já vinculada no estudo: mantém o formulário e, após recarregar, lista um único candidato', async () => {
    persisted = [{ ...row, id: 'candidate-participant-1' }];
    const view = renderPage();
    await selectStudy('study-1');
    await screen.findByRole('row', { name: /Ana Silva/ });
    const dialog = await openWith('participant-1', 'Ana Silva');
    fireEvent.submit(within(dialog).getByRole('form'));

    expect((await within(dialog).findByRole('alert')).textContent).toBe('Esta conta já está vinculada a um candidato neste estudo.');
    expect(screen.getByRole('dialog', { name: 'Cadastrar candidato' })).toBe(dialog);
    expect((within(dialog).getByLabelText(/Conta participante/) as HTMLSelectElement).value).toBe('participant-1');
    expect(screen.queryByText('Candidato cadastrado com sucesso!')).toBeNull();

    view.unmount();
    renderPage();
    await selectStudy('study-1');
    await screen.findByRole('row', { name: /Ana Silva/ });
    expect(screen.getAllByRole('row', { name: /Ana Silva/ })).toHaveLength(1);
    expect(posts()).toHaveLength(1);
  });
});

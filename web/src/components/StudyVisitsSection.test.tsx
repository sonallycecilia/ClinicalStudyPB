import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StudyVisitsSection } from './StudyVisitsSection';
import { StudiesPage } from '../pages/StudiesPage';
import type { Study } from '../studies/studiesApi';
import type { PlannedVisit, VisitActivity } from '../studies/visitsApi';
import type { ScheduledVisit } from '../visits/scheduledVisitsApi';
import type { WebUser } from '../types';

const { mockUseAuth, mockRequest } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockRequest: vi.fn(),
}));

vi.mock('../auth/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

const researcher: WebUser = {
  id: 'researcher-id',
  name: 'Marina Costa',
  email: 'marina@example.test',
  phone: '83999990000',
  role: 'Pesquisador',
  status: 'Ativo',
  createdAt: '2026-10-01T12:00:00.000Z',
};

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

type Override = (path: string, init: RequestInit | undefined) => Response | null;

type LoseResponse = (path: string, body: Record<string, unknown>) => boolean;

/**
 * API em memória que grava visitas e atividades como o backend, com falhas injetáveis.
 * `loseResponse` simula a conexão caindo depois de o backend gravar.
 */
function routeApi(seed: { visits?: PlannedVisit[]; activities?: VisitActivity[] } = {}, override?: Override, loseResponse?: LoseResponse) {
  const visits = [...(seed.visits ?? [])];
  const activities = [...(seed.activities ?? [])];
  let nextId = 1;
  mockRequest.mockImplementation(async (path: string, init?: RequestInit) => {
    const custom = override?.(path, init);
    if (custom) return custom;
    const single = /^\/studies\/([^/]+)\/visits\/([^/]+)$/.exec(path);
    if (single && init?.method === 'PATCH') {
      const index = visits.findIndex((item) => item.studyId === single[1] && item.id === single[2]);
      if (index === -1) return jsonResponse({ message: 'Visita prevista não encontrada neste estudo.' }, 404);
      visits[index] = { ...visits[index], ...JSON.parse(String(init.body)) as Partial<PlannedVisit> };
      return jsonResponse(visits[index]);
    }
    const match = /^\/studies\/([^/]+)\/visits(?:\/([^/]+)\/activities)?$/.exec(path);
    if (!match) return jsonResponse({ message: 'Not Found' }, 404);
    const [, studyId, visitId] = match;
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
    if (init?.method === 'POST' && visitId) {
      const created = { id: `activity-${nextId++}`, visitId, description: null, ...body } as VisitActivity;
      activities.push(created);
      if (loseResponse?.(path, body)) throw new TypeError('Failed to fetch');
      return jsonResponse(created, 201);
    }
    if (init?.method === 'POST') {
      const created = { id: `visit-${nextId++}`, studyId, ...body } as PlannedVisit;
      visits.push(created);
      if (loseResponse?.(path, body)) throw new TypeError('Failed to fetch');
      return jsonResponse(created, 201);
    }
    if (visitId) return jsonResponse(activities.filter((item) => item.visitId === visitId));
    return jsonResponse(visits.filter((item) => item.studyId === studyId).sort((a, b) => a.order - b.order));
  });
  return { visits, activities };
}

const baseline: PlannedVisit = { id: 'v1', studyId: 'study-one', name: 'Consulta inicial', order: 1, intervalDays: null, description: 'Realizada após a inclusão.' };
const followUp: PlannedVisit = { id: 'v2', studyId: 'study-one', name: 'Retorno', order: 2, intervalDays: 14, description: null };
const vitals: VisitActivity = { id: 'a1', visitId: 'v1', name: 'Coleta de sinais vitais', type: 'Exame', description: 'Aferir pressão arterial.' };

const posts = () => mockRequest.mock.calls
  .filter(([, init]) => init?.method === 'POST')
  .map(([path, init]) => [path, JSON.parse(String(init.body))]);

async function openForm() {
  fireEvent.click(await screen.findByRole('button', { name: '+ Cadastrar visita' }));
  return screen.getByRole('dialog', { name: 'Cadastrar visita prevista' });
}

function fill(scope: HTMLElement, label: RegExp, value: string) {
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
}

function addActivity(dialog: HTMLElement, index: number, name: string, type: string) {
  fireEvent.click(within(dialog).getByRole('button', { name: '+ Adicionar atividade' }));
  const group = within(dialog).getByRole('group', { name: `Atividade ${index}` });
  fill(group, /Nome da atividade/, name);
  fill(group, /^Tipo/, type);
  return group;
}

beforeEach(() => {
  mockUseAuth.mockReturnValue({ user: researcher, accessToken: 'token', request: mockRequest });
});

afterEach(() => {
  cleanup();
  mockRequest.mockReset();
  vi.clearAllMocks();
});

describe('StudyVisitsSection — listagem', () => {
  it('exibe as visitas do estudo em ordem, com intervalo, descrição e atividades', async () => {
    routeApi({ visits: [followUp, baseline], activities: [vitals] });
    render(<StudyVisitsSection studyId="study-one" />);

    expect(screen.getByRole('status').textContent).toBe('Carregando visitas...');
    const first = await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ });
    const second = screen.getByRole('article', { name: /Visita 2 Retorno/ });
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(first).getByText('Realizada após a inclusão.')).toBeTruthy();
    expect(within(first).getByText('Intervalo não informado')).toBeTruthy();
    expect(within(first).getByText('Coleta de sinais vitais')).toBeTruthy();
    expect(within(first).getByText('Exame')).toBeTruthy();
    expect(within(first).getByText('1 atividade')).toBeTruthy();
    expect(within(second).getByText('14 dias após a visita anterior')).toBeTruthy();
    expect(within(second).getByText('Nenhuma atividade cadastrada.')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith('/studies/study-one/visits', expect.anything());
    expect(mockRequest).toHaveBeenCalledWith('/studies/study-one/visits/v1/activities', expect.anything());
  });

  it('informa quando o estudo não possui visitas', async () => {
    routeApi();
    render(<StudyVisitsSection studyId="study-one" />);
    expect(await screen.findByText('Nenhuma visita prevista cadastrada para este estudo.')).toBeTruthy();
  });

  it('exibe o erro de carregamento e permite tentar novamente', async () => {
    let fail = true;
    routeApi({ visits: [baseline] }, () => fail ? jsonResponse({ message: 'Internal server error' }, 500) : null);
    render(<StudyVisitsSection studyId="study-one" />);

    expect((await screen.findByRole('alert')).textContent).toBe('Ocorreu um erro inesperado ao carregar as visitas. Tente novamente em alguns instantes.');
    expect(screen.getByRole('button', { name: '+ Cadastrar visita' })).toHaveProperty('disabled', true);
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByRole('article', { name: /Consulta inicial/ })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('não oferece nova tentativa quando o acesso é negado', async () => {
    routeApi({}, () => jsonResponse({ message: 'Somente o pesquisador proprietário pode consultar as visitas.' }, 403));
    render(<StudyVisitsSection studyId="study-one" />);

    expect((await screen.findByRole('alert')).textContent).toBe('Somente o pesquisador proprietário pode consultar as visitas.');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull();
  });

  it('não mistura visitas ao trocar de estudo', async () => {
    routeApi({ visits: [baseline, { ...followUp, id: 'v9', studyId: 'study-two', name: 'Visita de outro estudo' }] });
    const { rerender } = render(<StudyVisitsSection key="study-one" studyId="study-one" />);
    expect(await screen.findByText('Consulta inicial')).toBeTruthy();

    rerender(<StudyVisitsSection key="study-two" studyId="study-two" />);

    expect(await screen.findByText('Visita de outro estudo')).toBeTruthy();
    expect(screen.queryByText('Consulta inicial')).toBeNull();
  });
});

describe('StudyVisitsSection — cadastro', () => {
  it('cadastra a visita com várias atividades no estudo correto e atualiza a lista', async () => {
    routeApi({ visits: [baseline] });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    expect(within(dialog).getByLabelText(/^Ordem/)).toHaveProperty('value', '2');
    fill(dialog, /Nome da visita/, '  Retorno  ');
    fill(dialog, /Intervalo/, '14');
    fill(dialog, /Descrição da visita/, 'Primeiro retorno.');
    const blood = addActivity(dialog, 1, 'Coleta de sangue', 'Exame');
    fill(blood, /Descrição da atividade/, '  Tubo com EDTA.  ');
    addActivity(dialog, 2, 'Questionário de sono', 'Questionário');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect((await screen.findByText('Visita cadastrada com sucesso.'))).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posts()).toEqual([
      ['/studies/study-one/visits', { name: 'Retorno', order: 2, intervalDays: 14, description: 'Primeiro retorno.' }],
      ['/studies/study-one/visits/visit-1/activities', { name: 'Coleta de sangue', type: 'Exame', description: 'Tubo com EDTA.' }],
      ['/studies/study-one/visits/visit-1/activities', { name: 'Questionário de sono', type: 'Questionário', description: null }],
    ]);
    const created = await screen.findByRole('article', { name: /Visita 2 Retorno/ });
    expect(within(created).getByText('Coleta de sangue')).toBeTruthy();
    expect(within(created).getByText('Tubo com EDTA.')).toBeTruthy();
    expect(within(created).getByText('Questionário de sono')).toBeTruthy();
  });

  it('permite cadastrar uma visita sem atividades e remover atividades adicionadas', async () => {
    routeApi();
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, '', '');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover atividade 1' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect(await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ })).toBeTruthy();
    expect(posts()).toEqual([['/studies/study-one/visits', { name: 'Consulta inicial', order: 1, intervalDays: null, description: null }]]);
  });

  it('remove uma atividade do meio sem perder as demais nem manter os erros da removida', async () => {
    routeApi();
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    addActivity(dialog, 2, '', '');
    addActivity(dialog, 3, 'Questionário', 'Entrevista');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));
    expect(within(within(dialog).getByRole('group', { name: 'Atividade 2' })).getAllByRole('alert')).toHaveLength(2);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover atividade 2' }));

    expect(within(dialog).queryAllByRole('alert')).toEqual([]);
    expect(within(dialog).getByText('2 atividades')).toBeTruthy();
    expect(within(within(dialog).getByRole('group', { name: 'Atividade 1' })).getByLabelText(/Nome da atividade/)).toHaveProperty('value', 'Coleta');
    expect(within(within(dialog).getByRole('group', { name: 'Atividade 2' })).getByLabelText(/Nome da atividade/)).toHaveProperty('value', 'Questionário');
    expect(within(dialog).queryByRole('group', { name: 'Atividade 3' })).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));
    expect(await screen.findByText('Visita cadastrada com sucesso.')).toBeTruthy();
    expect(posts().map(([path, body]) => [path, body.name])).toEqual([
      ['/studies/study-one/visits', 'Consulta inicial'],
      ['/studies/study-one/visits/visit-1/activities', 'Coleta'],
      ['/studies/study-one/visits/visit-1/activities', 'Questionário'],
    ]);
  });

  it('valida campos obrigatórios, limites e ordem repetida sem chamar a API', async () => {
    routeApi({ visits: [baseline] });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, '   ');
    fill(dialog, /^Ordem/, '1');
    fill(dialog, /Descrição da visita/, 'x'.repeat(2001));
    const activity = addActivity(dialog, 1, 'x'.repeat(151), '');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    const alerts = () => within(dialog).getAllByRole('alert').map((item) => item.textContent);
    expect(alerts()).toEqual([
      'Este campo é obrigatório.',
      'Já existe uma visita com essa ordem neste estudo.',
      'Informe no máximo 2000 caracteres.',
      'Informe no máximo 150 caracteres.',
      'Este campo é obrigatório.',
    ]);
    expect(within(activity).getByLabelText(/^Tipo/).getAttribute('aria-invalid')).toBe('true');

    fill(dialog, /^Ordem/, '0');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));
    expect(alerts()).toContain('Informe um número inteiro maior ou igual a 1.');
    expect(posts()).toEqual([]);
  });

  it.each([
    ['Ordem', '-1', 'Informe um número inteiro maior ou igual a 1.'],
    ['Ordem', '1.5', 'Informe um número inteiro maior ou igual a 1.'],
    ['Ordem', '2,5', 'Informe um número inteiro maior ou igual a 1.'],
    ['Ordem', 'abc', 'Informe um número inteiro maior ou igual a 1.'],
    ['Ordem', '   ', 'Este campo é obrigatório.'],
    ['Ordem', '2147483648', 'Informe um número de no máximo 2147483647.'],
    ['Intervalo', '-1', 'Informe um número inteiro maior ou igual a 0.'],
    ['Intervalo', '1.5', 'Informe um número inteiro maior ou igual a 0.'],
    ['Intervalo', '2147483648', 'Informe um número de no máximo 2147483647.'],
  ])('recusa %s com o valor "%s" sem alterar o que foi digitado', async (label, value, message) => {
    routeApi();
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, 'Consulta');
    fill(dialog, new RegExp(`^${label}`), value);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    const input = within(dialog).getByLabelText(new RegExp(`^${label}`));
    expect(within(dialog).getByRole('alert').textContent).toBe(message);
    expect(input).toHaveProperty('value', value);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(posts()).toEqual([]);
  });

  it('aceita intervalo zero, valores nos limites e remove espaços das pontas antes de salvar', async () => {
    routeApi();
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, `  ${'n'.repeat(150)}  `);
    fill(dialog, /^Ordem/, ' 3 ');
    fill(dialog, /Intervalo/, '0');
    fill(dialog, /Descrição da visita/, `${'d'.repeat(2000)}   `);
    const activity = addActivity(dialog, 1, '  Coleta  ', ` ${'t'.repeat(50)} `);
    fill(activity, /Descrição da atividade/, '   ');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect(await screen.findByText('Visita cadastrada com sucesso.')).toBeTruthy();
    expect(posts()).toEqual([
      ['/studies/study-one/visits', { name: 'n'.repeat(150), order: 3, intervalDays: 0, description: 'd'.repeat(2000) }],
      ['/studies/study-one/visits/visit-1/activities', { name: 'Coleta', type: 't'.repeat(50), description: null }],
    ]);
  });

  it('recusa campos de atividade vazios, só com espaços ou acima dos limites', async () => {
    routeApi();
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, 'Consulta');
    const blank = addActivity(dialog, 1, '   ', '   ');
    const long = addActivity(dialog, 2, 'Coleta', 't'.repeat(51));
    fill(long, /Descrição da atividade/, 'd'.repeat(2001));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect(within(blank).getAllByRole('alert').map((item) => item.textContent)).toEqual(['Este campo é obrigatório.', 'Este campo é obrigatório.']);
    expect(within(long).getAllByRole('alert').map((item) => item.textContent)).toEqual(['Informe no máximo 50 caracteres.', 'Informe no máximo 2000 caracteres.']);
    expect(posts()).toEqual([]);
  });

  it('atualiza e remove as mensagens conforme os campos são corrigidos', async () => {
    routeApi({ visits: [baseline] });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    const activity = addActivity(dialog, 1, '', '');

    fill(dialog, /^Ordem/, '');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));
    const orderError = () => within(dialog).getByLabelText(/^Ordem/).closest('label')?.querySelector('[role="alert"]')?.textContent;
    expect(orderError()).toBe('Este campo é obrigatório.');

    fill(dialog, /^Ordem/, '1.5');
    expect(orderError()).toBe('Informe um número inteiro maior ou igual a 1.');
    fill(dialog, /^Ordem/, '1');
    expect(orderError()).toBe('Já existe uma visita com essa ordem neste estudo.');
    fill(dialog, /^Ordem/, '2');
    expect(orderError()).toBeUndefined();
    expect(within(dialog).getByLabelText(/^Ordem/).getAttribute('aria-invalid')).toBe('false');

    fill(dialog, /Nome da visita/, '   ');
    expect(within(dialog).getByLabelText(/Nome da visita/).getAttribute('aria-invalid')).toBe('true');
    fill(dialog, /Nome da visita/, 'Retorno');
    fill(activity, /Nome da atividade/, 'Coleta');
    fill(activity, /^Tipo/, 'Exame');
    expect(within(dialog).queryAllByRole('alert')).toEqual([]);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));
    expect(await screen.findByText('Visita cadastrada com sucesso.')).toBeTruthy();
  });

  it('não envia a visita duas vezes enquanto o cadastro está em andamento', async () => {
    let release: (response: Response) => void = () => undefined;
    routeApi();
    const routed = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => init?.method === 'POST'
      ? await new Promise<Response>((resolve) => { release = resolve; })
      : routed(path, init));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta');

    const form = dialog.querySelector('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(within(dialog).getByRole('button', { name: 'Salvando...' })).toHaveProperty('disabled', true);
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveProperty('disabled', true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvando...' }));
    expect(posts()).toHaveLength(1);

    release(jsonResponse({ ...baseline, id: 'visit-x', name: 'Consulta' }, 201));
    expect(await screen.findByText('Visita cadastrada com sucesso.')).toBeTruthy();
    expect(posts()).toHaveLength(1);
  });

  it('traduz a recusa de validação da API e destaca o campo da visita, preservando os dados', async () => {
    routeApi({}, (_path, init) => init?.method === 'POST'
      ? jsonResponse({ statusCode: 400, message: ['name must be shorter than or equal to 150 characters'], error: 'Bad Request' }, 400)
      : null);
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    await within(dialog).findByText('Os dados da visita foram recusados pelo servidor. Revise os campos e tente novamente.');
    expect(within(dialog).getByText('O servidor recusou este valor. Revise o campo.')).toBeTruthy();
    expect(within(dialog).queryByText(/must be/)).toBeNull();
    expect(within(dialog).getByLabelText(/Nome da visita/).getAttribute('aria-invalid')).toBe('true');
    expect(within(dialog).getByLabelText(/Nome da visita/)).toHaveProperty('value', 'Consulta');
  });

  it('destaca a atividade recusada pela API depois de a visita ser gravada', async () => {
    routeApi({}, (path, init) => init?.method === 'POST' && path.endsWith('/activities') && String(init.body).includes('Questionário')
      ? jsonResponse({ statusCode: 400, message: ['type must be shorter than or equal to 50 characters'], error: 'Bad Request' }, 400)
      : null);
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    addActivity(dialog, 2, 'Questionário', 'Entrevista');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect(await within(dialog).findByText(/^A visita foi salva com 1 atividade, mas 1 atividade não foi salva\./)).toBeTruthy();
    const pending = within(dialog).getByRole('group', { name: 'Atividade 1' });
    expect(within(dialog).queryByRole('group', { name: 'Atividade 2' })).toBeNull();
    expect(within(pending).getByLabelText(/Nome da atividade/)).toHaveProperty('value', 'Questionário');
    expect(within(pending).getByLabelText(/^Tipo/).getAttribute('aria-invalid')).toBe('true');
    expect(within(pending).getByText('O servidor recusou este valor. Revise o campo.')).toBeTruthy();
  });

  it('mantém os dados preenchidos quando o backend recusa a visita', async () => {
    routeApi({}, (_path, init) => init?.method === 'POST' ? jsonResponse({ message: 'Já existe uma visita com essa ordem neste estudo.' }, 409) : null);
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    const alerts = await within(dialog).findAllByRole('alert');
    expect(alerts.map((item) => item.textContent)).toEqual(['Já existe uma visita com essa ordem neste estudo.', 'Já existe uma visita com essa ordem neste estudo.']);
    expect(within(dialog).getByLabelText(/^Ordem/).getAttribute('aria-invalid')).toBe('true');
    expect(within(dialog).getByLabelText(/Nome da visita/)).toHaveProperty('value', 'Consulta inicial');
    expect(within(dialog).getByLabelText(/Nome da atividade/)).toHaveProperty('value', 'Coleta');
    expect(within(dialog).getByRole('button', { name: 'Cadastrar visita' })).toHaveProperty('disabled', false);
    expect(posts()).toHaveLength(1);
  });

  it('após falha em uma atividade, tenta novamente somente as pendentes sem duplicar a visita', async () => {
    let failActivity = true;
    routeApi({}, (path, init) => {
      const body = init?.body ? String(init.body) : '';
      return failActivity && path.endsWith('/activities') && body.includes('Questionário') ? jsonResponse({}, 500) : null;
    });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    addActivity(dialog, 2, 'Questionário', 'Entrevista');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect((await within(dialog).findByRole('alert')).textContent)
      .toBe('A visita foi salva com 1 atividade, mas 1 atividade não foi salva. Ocorreu um erro inesperado ao salvar a visita. Tente novamente em alguns instantes.');
    expect(within(dialog).getByLabelText(/Nome da visita/)).toHaveProperty('disabled', true);
    expect(within(dialog).getByLabelText(/Nome da atividade/)).toHaveProperty('value', 'Questionário');

    failActivity = false;
    mockRequest.mockClear();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Visita cadastrada com sucesso.')).toBeTruthy();
    expect(posts()).toEqual([['/studies/study-one/visits/visit-1/activities', { name: 'Questionário', type: 'Entrevista', description: null }]]);
    const created = await screen.findByRole('article', { name: /Consulta inicial/ });
    expect(within(created).getByText('2 atividades')).toBeTruthy();
  });

  it('ao fechar depois de um salvamento parcial, atualiza a lista com o que foi gravado', async () => {
    routeApi({}, (path, init) => init?.method === 'POST' && path.endsWith('/activities') ? jsonResponse({}, 500) : null);
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();

    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));
    await within(dialog).findByRole('alert');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }));

    expect(await screen.findByRole('article', { name: /Consulta inicial/ })).toBeTruthy();
    expect(screen.queryByText('Visita cadastrada com sucesso.')).toBeNull();
  });

  it('cancelar não envia dados', async () => {
    routeApi();
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(posts()).toEqual([]);
  });
});

describe('StudyVisitsSection — integração com a API', () => {
  it('exibe cada atividade na visita à qual pertence', async () => {
    routeApi({
      visits: [baseline, followUp],
      activities: [vitals, { id: 'a2', visitId: 'v2', name: 'Questionário de sono', type: 'Questionário', description: null }],
    });
    render(<StudyVisitsSection studyId="study-one" />);

    const first = await screen.findByRole('list', { name: 'Atividades de Consulta inicial' });
    const second = screen.getByRole('list', { name: 'Atividades de Retorno' });
    expect(within(first).getAllByRole('listitem').map((item) => item.querySelector('strong')?.textContent)).toEqual(['Coleta de sinais vitais']);
    expect(within(second).getAllByRole('listitem').map((item) => item.querySelector('strong')?.textContent)).toEqual(['Questionário de sono']);
    expect(mockRequest).toHaveBeenCalledWith('/studies/study-one/visits/v2/activities', expect.anything());
  });

  it('interrompe o carregamento ao sair da tela', async () => {
    mockRequest.mockImplementation(() => new Promise<Response>(() => undefined));
    const { unmount } = render(<StudyVisitsSection studyId="study-one" />);
    const signal = mockRequest.mock.calls[0]?.[1]?.signal as AbortSignal;
    expect(signal.aborted).toBe(false);

    unmount();

    expect(signal.aborted).toBe(true);
  });

  it('não envia a visita de novo quando a conexão cai depois de o backend gravá-la', async () => {
    let lose = true;
    const store = routeApi({}, undefined, (path) => lose && path.endsWith('/visits'));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect((await within(dialog).findByRole('alert')).textContent).toBe('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
    expect(within(dialog).getByLabelText(/Nome da visita/)).toHaveProperty('value', 'Consulta inicial');
    lose = false;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect(await screen.findByText('Visita cadastrada com sucesso.')).toBeTruthy();
    expect(store.visits).toHaveLength(1);
    expect(store.activities.map((item) => [item.visitId, item.name])).toEqual([['visit-1', 'Coleta']]);
    expect(within(await screen.findByRole('article', { name: /Consulta inicial/ })).getByText('Coleta')).toBeTruthy();
  });

  it('não duplica a atividade quando a conexão cai depois de o backend gravá-la', async () => {
    let lose = true;
    const store = routeApi({}, undefined, (path, body) => lose && path.endsWith('/activities') && body.name === 'Coleta');
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    addActivity(dialog, 2, 'Questionário', 'Entrevista');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    await within(dialog).findByText(/^A visita foi salva, mas 2 atividades não foram salvas\./);
    lose = false;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Visita cadastrada com sucesso.')).toBeTruthy();
    expect(store.activities.map((item) => item.name)).toEqual(['Coleta', 'Questionário']);
    expect(within(await screen.findByRole('article', { name: /Consulta inicial/ })).getByText('2 atividades')).toBeTruthy();
  });

  it('ao fechar após uma falha de conexão, recarrega a lista com o que o backend gravou', async () => {
    routeApi({}, undefined, (path) => path.endsWith('/visits'));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta inicial');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));
    await within(dialog).findByRole('alert');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(await screen.findByRole('article', { name: /Consulta inicial/ })).toBeTruthy();
  });

  it.each([
    [401, { message: 'Sessão inválida.' }, 'Sessão inválida.'],
    [403, { message: 'Somente o pesquisador proprietário pode cadastrar visitas.' }, 'Somente o pesquisador proprietário pode cadastrar visitas.'],
    [404, { message: 'Cannot POST' }, 'Estudo ou visita não encontrada. Volte à lista de estudos e tente novamente.'],
    [500, { message: 'Internal server error' }, 'Ocorreu um erro inesperado ao salvar a visita. Tente novamente em alguns instantes.'],
  ])('exibe uma mensagem compreensível quando o cadastro responde HTTP %i', async (status, body, message) => {
    routeApi({}, (_path, init) => init?.method === 'POST' ? jsonResponse(body, status) : null);
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta inicial');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect((await within(dialog).findByRole('alert')).textContent).toBe(message);
    expect(within(dialog).getByLabelText(/Nome da visita/)).toHaveProperty('value', 'Consulta inicial');
  });
});

describe('StudyVisitsSection — estudo encerrado', () => {
  it('em modo somente leitura, mantém a listagem e não oferece o cadastro', async () => {
    routeApi({ visits: [baseline], activities: [vitals] });
    render(<StudyVisitsSection studyId="study-one" readOnly />);

    const visit = await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ });
    expect(within(visit).getByText('Coleta de sinais vitais')).toBeTruthy();
    expect(screen.getByText('Estudo encerrado: as visitas podem ser consultadas, mas não é possível cadastrar novas.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Cadastrar visita' })).toBeNull();
  });

  it('exibe a recusa do backend quando o estudo é encerrado durante o cadastro, preservando os dados', async () => {
    routeApi({}, (_path, init) => init?.method === 'POST'
      ? jsonResponse({ statusCode: 400, message: 'Não é possível alterar um estudo encerrado.', error: 'Bad Request' }, 400)
      : null);
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openForm();
    fill(dialog, /Nome da visita/, 'Consulta inicial');
    addActivity(dialog, 1, 'Coleta', 'Exame');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar visita' }));

    expect((await within(dialog).findByRole('alert')).textContent).toBe('Não é possível alterar um estudo encerrado.');
    expect(within(dialog).getAllByRole('alert')).toHaveLength(1);
    expect(within(dialog).getByLabelText(/Nome da visita/)).toHaveProperty('value', 'Consulta inicial');
    expect(within(dialog).getByLabelText(/Nome da atividade/)).toHaveProperty('value', 'Coleta');
  });
});

describe('StudyVisitsSection — detalhes do estudo', () => {
  const study: Study = {
    id: 'study-one', code: 'EST-001', title: 'Qualidade do sono', objective: 'Avaliar padrões de sono.',
    researcherId: researcher.id, researcher: researcher.name, startDate: '2026-10-01', endDate: '2026-12-31',
    participantLimit: 20, participantsLinked: 5, status: 'execução', kind: 'Estudo observacional', symbol: 'moon',
  };

  async function openDetails(status: Study['status']) {
    const current = { ...study, status };
    mockRequest.mockImplementation(async (path: string) => {
      if (path === '/studies') return jsonResponse([current]);
      if (path === '/studies/study-one') return jsonResponse(current);
      if (path === '/studies/study-one/visits') return jsonResponse([baseline]);
      return jsonResponse([]);
    });
    render(<StudiesPage />);
    fireEvent.click(await screen.findByRole('button', { name: `Ações de ${study.title}` }));
    fireEvent.click(screen.getByRole('button', { name: /Ver detalhes/ }));
    return await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ });
  }

  it('oferece o cadastro de visitas em estudo não encerrado', async () => {
    await openDetails('execução');
    expect(screen.getByRole('button', { name: '+ Cadastrar visita' })).toBeTruthy();
  });

  it('lista as visitas, mas não oferece o cadastro, em estudo encerrado', async () => {
    await openDetails('encerrado');
    expect(screen.queryByRole('button', { name: '+ Cadastrar visita' })).toBeNull();
    expect(screen.getByText('Estudo encerrado: as visitas podem ser consultadas, mas não é possível cadastrar novas.')).toBeTruthy();
  });

  it('ao encerrar o estudo pela API nos detalhes, mantém as visitas e deixa de oferecer o cadastro', async () => {
    await openDetails('execução');
    const routed = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => path === '/studies/study-one/status'
      ? jsonResponse({ ...study, status: JSON.parse(String(init?.body)).status })
      : routed(path, init));

    fireEvent.click(screen.getByRole('button', { name: /Alterar estado/ }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Alterar estado do estudo' })).getByRole('button', { name: 'Confirmar alteração' }));

    expect(await screen.findByText('Estado do estudo "Qualidade do sono" alterado para Encerrado.')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith('/studies/study-one/status', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'encerrado' }) }));
    const hero = screen.getByRole('heading', { level: 1, name: study.title }).closest('header')!;
    expect(within(hero).getByText('Encerrado').classList.contains('status-encerrado')).toBe(true);
    expect(screen.getByRole('article', { name: /Visita 1 Consulta inicial/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Cadastrar visita' })).toBeNull();
    expect(screen.getByText('Estudo encerrado: as visitas podem ser consultadas, mas não é possível cadastrar novas.')).toBeTruthy();
  });

  it('ao trocar de estudo nos detalhes, mostra o estado e as visitas somente do estudo aberto', async () => {
    const other: Study = { ...study, id: 'study-two', code: 'EST-002', title: 'Atividade física', status: 'planejamento' };
    const otherVisit: PlannedVisit = { ...baseline, id: 'v9', studyId: 'study-two', name: 'Avaliação física' };
    mockRequest.mockImplementation(async (path: string) => {
      if (path === '/studies') return jsonResponse([study, other]);
      if (path === '/studies/study-one') return jsonResponse(study);
      if (path === '/studies/study-two') return jsonResponse(other);
      if (path === '/studies/study-one/visits') return jsonResponse([baseline]);
      if (path === '/studies/study-two/visits') return jsonResponse([otherVisit]);
      return jsonResponse([]);
    });
    render(<StudiesPage />);
    const heroOf = (title: string) => screen.getByRole('heading', { level: 1, name: title }).closest('header')!;

    fireEvent.click(await screen.findByRole('button', { name: `Ações de ${study.title}` }));
    fireEvent.click(screen.getByRole('button', { name: /Ver detalhes/ }));
    expect(await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ })).toBeTruthy();
    expect(within(heroOf(study.title)).getByText('Execução')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar aos estudos' }));
    fireEvent.click(await screen.findByRole('button', { name: `Ações de ${other.title}` }));
    fireEvent.click(screen.getByRole('button', { name: /Ver detalhes/ }));

    expect(await screen.findByRole('article', { name: /Visita 1 Avaliação física/ })).toBeTruthy();
    expect(screen.queryByRole('article', { name: /Consulta inicial/ })).toBeNull();
    expect(within(heroOf(other.title)).getByText('Planejamento')).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Cadastrar visita' })).toBeTruthy();
  });
});

describe('StudyVisitsSection — adicionar atividade a visita existente (S3C-W1-02)', () => {
  const scheduledFollowUp: ScheduledVisit = {
    id: 'sv1', studyId: 'study-one', participationId: 'p1', participantName: 'Participante Teste',
    plannedVisitId: 'v2', plannedVisitName: 'Retorno', plannedVisitOrder: 2,
    scheduledAt: '2026-12-01T12:00:00.000Z', status: 'Agendada', realizedAt: null, observation: null, createdAt: '2026-11-20T12:00:00.000Z',
  };

  /** Agenda do estudo (E03) servida junto à API de visitas em memória. */
  function withSchedule(schedule: ScheduledVisit[]): Override {
    return (path) => path.startsWith('/studies/study-one/scheduled-visits') ? jsonResponse(schedule) : null;
  }

  async function openAddActivity(visitName: string) {
    fireEvent.click(await screen.findByRole('button', { name: `Adicionar atividade à visita ${visitName}` }));
    return screen.getByRole('dialog', { name: 'Adicionar atividade à visita' });
  }

  function fillNewActivity(dialog: HTMLElement, name: string, type: string) {
    fill(dialog, /Nome da atividade/, name);
    fill(dialog, /^Tipo/, type);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar atividade' }));
  }

  it('oferece a ação somente nas visitas previstas sem agendamento', async () => {
    routeApi({ visits: [baseline, followUp], activities: [vitals] }, withSchedule([scheduledFollowUp]));
    render(<StudyVisitsSection studyId="study-one" />);

    const first = await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ });
    const second = screen.getByRole('article', { name: /Visita 2 Retorno/ });
    expect(await within(first).findByRole('button', { name: 'Adicionar atividade à visita Consulta inicial' })).toBeTruthy();
    expect(within(second).queryByRole('button', { name: /Adicionar atividade/ })).toBeNull();
    expect(within(second).getByText('Visita com agendamento: as atividades não podem ser alteradas.')).toBeTruthy();
  });

  it('envia a atividade com o identificador da visita e mantém as anteriores visíveis após recarga', async () => {
    const store = routeApi({ visits: [baseline], activities: [vitals] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openAddActivity('Consulta inicial');

    // As atividades anteriores aparecem no diálogo, somente para consulta.
    expect(within(dialog).getByRole('list', { name: 'Atividades de Consulta inicial' })).toBeTruthy();
    fillNewActivity(dialog, '  Questionário simulado ', 'Questionário');

    expect((await screen.findByRole('status')).textContent).toBe('Atividade adicionada à visita Consulta inicial.');
    expect(posts()).toEqual([['/studies/study-one/visits/v1/activities', { name: 'Questionário simulado', type: 'Questionário', description: null }]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Atividades de Consulta inicial' })).getAllByRole('listitem')
      .map((item) => item.querySelector('strong')?.textContent)).toEqual(['Coleta de sinais vitais', 'Questionário simulado']));
    expect(store.activities).toHaveLength(2);
  });

  it('valida os campos obrigatórios sem enviar a atividade', async () => {
    routeApi({ visits: [baseline] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openAddActivity('Consulta inicial');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar atividade' }));

    expect(within(dialog).getAllByText('Este campo é obrigatório.')).toHaveLength(2);
    expect(posts()).toEqual([]);
  });

  it('exibe a recusa 422 da visita já agendada, preserva o texto e confere a agenda de novo ao fechar', async () => {
    let schedule: ScheduledVisit[] = [];
    routeApi({ visits: [baseline] }, (path, init) => {
      if (path.startsWith('/studies/study-one/scheduled-visits')) return jsonResponse(schedule);
      return init?.method === 'POST' ? jsonResponse({ statusCode: 422, message: 'Visita prevista já possui agendamentos.' }, 422) : null;
    });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openAddActivity('Consulta inicial');
    fillNewActivity(dialog, 'Questionário simulado', 'Questionário');

    expect((await within(dialog).findByRole('alert')).textContent).toBe('Visita prevista já possui agendamentos.');
    expect(within(dialog).getByLabelText(/Nome da atividade/)).toHaveProperty('value', 'Questionário simulado');

    schedule = [{ ...scheduledFollowUp, plannedVisitId: 'v1', plannedVisitName: 'Consulta inicial', plannedVisitOrder: 1 }];
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('Visita com agendamento: as atividades não podem ser alteradas.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Adicionar atividade à visita/ })).toBeNull();
  });

  it('usa um texto próprio quando a recusa 422 não traz mensagem', async () => {
    routeApi({ visits: [baseline] }, (path, init) => {
      if (path.startsWith('/studies/study-one/scheduled-visits')) return jsonResponse([]);
      return init?.method === 'POST' ? jsonResponse({ statusCode: 422 }, 422) : null;
    });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openAddActivity('Consulta inicial');
    fillNewActivity(dialog, 'Questionário simulado', 'Questionário');

    expect((await within(dialog).findByRole('alert')).textContent).toBe('Não é possível alterar as atividades de uma visita que já possui agendamentos.');
  });

  it('não reenvia a atividade quando a conexão cai depois de o backend gravá-la', async () => {
    let lose = true;
    const store = routeApi({ visits: [baseline], activities: [vitals] }, withSchedule([]), () => lose);
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openAddActivity('Consulta inicial');
    fillNewActivity(dialog, 'Questionário simulado', 'Questionário');
    await within(dialog).findByRole('alert');

    lose = false;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));

    expect((await screen.findByRole('status')).textContent).toBe('Atividade adicionada à visita Consulta inicial.');
    expect(store.activities.map((item) => item.name)).toEqual(['Coleta de sinais vitais', 'Questionário simulado']);
  });

  it('sem a agenda, não oferece a ação e permite verificar de novo', async () => {
    let fail = true;
    routeApi({ visits: [baseline] }, (path) => path.startsWith('/studies/study-one/scheduled-visits')
      ? (fail ? jsonResponse({ message: 'Erro' }, 500) : jsonResponse([]))
      : null);
    render(<StudyVisitsSection studyId="study-one" />);

    const retry = await screen.findByRole('button', { name: 'Verificar agendamentos' });
    expect(screen.queryByRole('button', { name: /Adicionar atividade à visita/ })).toBeNull();
    fail = false;
    fireEvent.click(retry);

    expect(await screen.findByRole('button', { name: 'Adicionar atividade à visita Consulta inicial' })).toBeTruthy();
  });

  it('em estudo encerrado, não consulta a agenda nem oferece a ação', async () => {
    routeApi({ visits: [baseline] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" readOnly />);

    await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ });
    expect(screen.queryByRole('button', { name: /Adicionar atividade/ })).toBeNull();
    expect(mockRequest.mock.calls.some(([path]) => String(path).includes('scheduled-visits'))).toBe(false);
  });
});

describe('StudyVisitsSection — editar visita e recarregar atividades (S3C-W1-03)', () => {
  const scheduledBaseline: ScheduledVisit = {
    id: 'sv1', studyId: 'study-one', participationId: 'p1', participantName: 'Participante Teste',
    plannedVisitId: 'v1', plannedVisitName: 'Consulta inicial', plannedVisitOrder: 1,
    scheduledAt: '2026-12-01T12:00:00.000Z', status: 'Agendada', realizedAt: null, observation: null, createdAt: '2026-11-20T12:00:00.000Z',
  };

  function withSchedule(schedule: ScheduledVisit[]): Override {
    return (path) => path.startsWith('/studies/study-one/scheduled-visits') ? jsonResponse(schedule) : null;
  }

  const patches = () => mockRequest.mock.calls
    .filter(([, init]) => init?.method === 'PATCH')
    .map(([path, init]) => [path, JSON.parse(String(init.body))]);

  async function openEdit(visitName: string) {
    fireEvent.click(await screen.findByRole('button', { name: `Editar visita ${visitName}` }));
    return screen.getByRole('dialog', { name: 'Editar visita prevista' });
  }

  const value = (dialog: HTMLElement, label: RegExp) => (within(dialog).getByLabelText(label) as HTMLInputElement).value;
  const save = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

  it('preenche o formulário com os dados persistidos e mostra as atividades da visita', async () => {
    routeApi({ visits: [baseline, followUp], activities: [vitals] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');

    expect(value(dialog, /Nome da visita/)).toBe('Consulta inicial');
    expect(value(dialog, /^Ordem/)).toBe('1');
    expect(value(dialog, /Intervalo/)).toBe('');
    expect(value(dialog, /Descrição da visita/)).toBe('Realizada após a inclusão.');
    expect(within(within(dialog).getByRole('list', { name: 'Atividades de Consulta inicial' })).getByText('Coleta de sinais vitais')).toBeTruthy();
  });

  it('envia somente os campos alterados, recarrega a lista e reabre com os dados salvos', async () => {
    const store = routeApi({ visits: [baseline, followUp], activities: [vitals] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');

    fill(dialog, /Nome da visita/, '  Consulta de triagem ');
    fill(dialog, /Intervalo/, '7');
    save(dialog);

    expect((await screen.findByRole('status')).textContent).toBe('Visita Consulta de triagem atualizada com sucesso.');
    expect(patches()).toEqual([['/studies/study-one/visits/v1', { name: 'Consulta de triagem', intervalDays: 7 }]]);
    expect(store.visits[0]).toMatchObject({ name: 'Consulta de triagem', intervalDays: 7, description: 'Realizada após a inclusão.' });
    const article = await screen.findByRole('article', { name: /Visita 1 Consulta de triagem/ });
    expect(within(article).getByText('7 dias após a visita anterior')).toBeTruthy();
    expect(within(article).getByText('Coleta de sinais vitais')).toBeTruthy();

    const reopened = await openEdit('Consulta de triagem');
    expect(value(reopened, /Nome da visita/)).toBe('Consulta de triagem');
    expect(value(reopened, /Intervalo/)).toBe('7');
  });

  it('limpa intervalo e descrição enviando null', async () => {
    routeApi({ visits: [followUp] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Retorno');

    fill(dialog, /Intervalo/, '');
    save(dialog);

    await screen.findByText('Visita Retorno atualizada com sucesso.');
    expect(patches()).toEqual([['/studies/study-one/visits/v2', { intervalDays: null }]]);
  });

  it('não envia nada quando nenhum campo foi alterado', async () => {
    routeApi({ visits: [baseline] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');

    save(dialog);

    expect(within(dialog).getByText('Nenhum campo foi alterado.')).toBeTruthy();
    expect(patches()).toEqual([]);
  });

  it('valida os campos sem enviar e sem perder o que foi digitado', async () => {
    routeApi({ visits: [baseline, followUp] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');

    fill(dialog, /Nome da visita/, '   ');
    fill(dialog, /^Ordem/, '2');
    fill(dialog, /Descrição da visita/, 'Nova descrição');
    save(dialog);

    expect(within(dialog).getByText('Este campo é obrigatório.')).toBeTruthy();
    expect(within(dialog).getByText('Já existe uma visita com essa ordem neste estudo.')).toBeTruthy();
    expect(value(dialog, /Descrição da visita/)).toBe('Nova descrição');
    expect(patches()).toEqual([]);
  });

  it('mantém a própria ordem como válida', async () => {
    routeApi({ visits: [baseline, followUp] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Retorno');

    fill(dialog, /^Ordem/, '3');
    save(dialog);

    await screen.findByText('Visita Retorno atualizada com sucesso.');
    expect(patches()).toEqual([['/studies/study-one/visits/v2', { order: 3 }]]);
  });

  it('em visita com agendamento, bloqueia a ordem e permite alterar nome, intervalo e descrição (D09)', async () => {
    routeApi({ visits: [baseline] }, withSchedule([scheduledBaseline]));
    render(<StudyVisitsSection studyId="study-one" />);
    await screen.findByText('Visita com agendamento: as atividades não podem ser alteradas.');
    const dialog = await openEdit('Consulta inicial');

    expect(within(dialog).getByLabelText(/^Ordem/)).toHaveProperty('disabled', true);
    expect(within(dialog).getByText('Visita com agendamento: a ordem não pode ser alterada.')).toBeTruthy();
    fill(dialog, /Descrição da visita/, 'Descrição revisada');
    save(dialog);

    await screen.findByText('Visita Consulta inicial atualizada com sucesso.');
    expect(patches()).toEqual([['/studies/study-one/visits/v1', { description: 'Descrição revisada' }]]);
  });

  it('exibe a recusa 422 da ordem no campo, preserva os dados e atualiza a lista ao fechar', async () => {
    let schedule: ScheduledVisit[] = [];
    routeApi({ visits: [baseline] }, (path, init) => {
      if (path.startsWith('/studies/study-one/scheduled-visits')) return jsonResponse(schedule);
      return init?.method === 'PATCH'
        ? jsonResponse({ statusCode: 422, code: 'VISIT_ORDER_LOCKED', message: 'A ordem não pode ser alterada porque a visita prevista já possui agendamentos.' }, 422)
        : null;
    });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');
    await waitFor(() => expect(within(dialog).getByLabelText(/^Ordem/)).toHaveProperty('disabled', false));

    fill(dialog, /Nome da visita/, 'Consulta de triagem');
    fill(dialog, /^Ordem/, '5');
    save(dialog);

    const message = 'A ordem não pode ser alterada porque a visita prevista já possui agendamentos.';
    // A mensagem aparece no campo Ordem e no aviso do formulário.
    expect(await within(dialog).findAllByText(message)).toHaveLength(2);
    expect(within(dialog).getByLabelText(/^Ordem/)).toHaveProperty('ariaInvalid', 'true');
    expect(value(dialog, /Nome da visita/)).toBe('Consulta de triagem');
    expect(value(dialog, /^Ordem/)).toBe('5');

    schedule = [scheduledBaseline];
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('Visita com agendamento: as atividades não podem ser alteradas.')).toBeTruthy();
  });

  it('após falha de conexão, mantém os dados e permite tentar novamente', async () => {
    let fail = true;
    routeApi({ visits: [baseline] }, (path, init) => {
      if (path.startsWith('/studies/study-one/scheduled-visits')) return jsonResponse([]);
      if (init?.method === 'PATCH' && fail) throw new TypeError('Failed to fetch');
      return null;
    });
    render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');

    fill(dialog, /Nome da visita/, 'Consulta de triagem');
    save(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toBe('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
    expect(value(dialog, /Nome da visita/)).toBe('Consulta de triagem');
    fail = false;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));

    expect((await screen.findByRole('status')).textContent).toBe('Visita Consulta de triagem atualizada com sucesso.');
  });

  it('em estudo encerrado, não oferece a edição', async () => {
    routeApi({ visits: [baseline] }, withSchedule([]));
    render(<StudyVisitsSection studyId="study-one" readOnly />);

    await screen.findByRole('article', { name: /Visita 1 Consulta inicial/ });
    expect(screen.queryByRole('button', { name: /Editar visita/ })).toBeNull();
  });
});

describe('StudyVisitsSection — protocolo atualizado na agenda do estudo (S4-W1-02)', () => {
  const study: Study = {
    id: 'study-one', code: 'EST-001', title: 'Qualidade do sono', objective: 'Avaliar padrões de sono.',
    researcherId: researcher.id, researcher: researcher.name, startDate: '2026-10-01', endDate: '2026-12-31',
    participantLimit: 20, participantsLinked: 1, status: 'recrutamento', kind: 'Estudo observacional', symbol: 'moon',
  };

  /** A agenda (E03) devolve o nome e a ordem atuais da visita prevista, como o backend faz com o JOIN. */
  function openStudyWithSchedule() {
    const store = routeApi({ visits: [baseline, followUp], activities: [vitals] }, (path) => {
      if (path === '/studies') return jsonResponse([study]);
      if (path === '/studies/study-one') return jsonResponse(study);
      if (path.startsWith('/studies/study-one/scheduled-visits')) {
        const planned = store.visits.find((visit) => visit.id === 'v1')!;
        return jsonResponse([{
          id: 'sv1', studyId: 'study-one', participationId: 'p1', participantName: 'Participante Teste',
          plannedVisitId: 'v1', plannedVisitName: planned.name, plannedVisitOrder: planned.order,
          scheduledAt: '2026-12-01T12:00:00.000Z', status: 'Agendada', realizedAt: null, observation: null, createdAt: '2026-11-20T12:00:00.000Z',
        } satisfies ScheduledVisit]);
      }
      if (path.startsWith('/studies/study-one/participants')) return jsonResponse([]);
      return null;
    });
    render(<StudiesPage />);
    return store;
  }

  async function details() {
    fireEvent.click(await screen.findByRole('button', { name: `Ações de ${study.title}` }));
    fireEvent.click(screen.getByRole('button', { name: /Ver detalhes/ }));
    return await screen.findByRole('region', { name: 'Visitas agendadas' });
  }

  const scheduleCalls = () => mockRequest.mock.calls.filter(([path, init]) => path === '/studies/study-one/scheduled-visits' && !init?.method).length;

  it('mostra na agenda o novo nome da visita logo após salvar a edição, sem recarregar a página', async () => {
    openStudyWithSchedule();
    const agenda = await details();
    expect(await within(agenda).findByText(/Visita 1 — Consulta inicial/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Editar visita Consulta inicial' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar visita prevista' });
    fill(dialog, /Nome da visita/, 'Consulta de triagem');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByText('Visita Consulta de triagem atualizada com sucesso.')).toBeTruthy();
    const refreshed = screen.getByRole('region', { name: 'Visitas agendadas' });
    expect(await within(refreshed).findByText(/Visita 1 — Consulta de triagem/)).toBeTruthy();
    expect(within(refreshed).queryByText(/Consulta inicial/)).toBeNull();
  });

  it('consulta a agenda de novo depois de cadastrar visita ou adicionar atividade', async () => {
    openStudyWithSchedule();
    const agenda = await details();
    await within(agenda).findByText(/Visita 1 — Consulta inicial/);
    const before = scheduleCalls();

    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar atividade à visita Retorno' }));
    const dialog = screen.getByRole('dialog', { name: 'Adicionar atividade à visita' });
    fill(dialog, /Nome da atividade/, 'Questionário de sono');
    fill(dialog, /^Tipo/, 'Questionário');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar atividade' }));

    expect(await screen.findByText('Atividade adicionada à visita Retorno.')).toBeTruthy();
    await waitFor(() => expect(scheduleCalls()).toBeGreaterThan(before));
    // As atividades novas aparecem na visita, prontas para o registro de resultados da agenda.
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Atividades de Retorno' })).getByText('Questionário de sono')).toBeTruthy());
  });

  it('não consulta a agenda de novo quando a edição é cancelada', async () => {
    openStudyWithSchedule();
    const agenda = await details();
    await within(agenda).findByText(/Visita 1 — Consulta inicial/);
    const before = scheduleCalls();

    fireEvent.click(screen.getByRole('button', { name: 'Editar visita Consulta inicial' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Editar visita prevista' })).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Visitas agendadas' })).getByText(/Visita 1 — Consulta inicial/)).toBeTruthy();
    expect(scheduleCalls()).toBe(before);
  });
});

describe('StudyVisitsSection — edição de visita e atividades após falha e após recarregar (S4-W1-05)', () => {
  const noSchedule: Override = (path) => path.startsWith('/studies/study-one/scheduled-visits') ? jsonResponse([]) : null;
  const methodCalls = (method: string) => mockRequest.mock.calls.filter(([, init]) => init?.method === method);

  /** Desmonta e monta de novo a seção, como ao recarregar a página: só o que o backend gravou volta a aparecer. */
  async function reload(view: ReturnType<typeof render>, visitName: string) {
    view.unmount();
    const next = render(<StudyVisitsSection studyId="study-one" />);
    const article = await screen.findByRole('article', { name: new RegExp(`Visita \\d+ ${visitName}`) });
    return { view: next, article };
  }
  const activityNames = (article: HTMLElement, visitName: string) => within(within(article).getByRole('list', { name: `Atividades de ${visitName}` }))
    .getAllByRole('listitem').map((item) => item.querySelector('strong')?.textContent);
  async function openEdit(visitName: string) {
    fireEvent.click(await screen.findByRole('button', { name: `Editar visita ${visitName}` }));
    return screen.getByRole('dialog', { name: 'Editar visita prevista' });
  }
  async function openAddActivity(visitName: string) {
    fireEvent.click(await screen.findByRole('button', { name: `Adicionar atividade à visita ${visitName}` }));
    return screen.getByRole('dialog', { name: 'Adicionar atividade à visita' });
  }
  const value = (dialog: HTMLElement, label: RegExp) => (within(dialog).getByLabelText(label) as HTMLInputElement).value;

  it('edição recusada: ao recarregar, a lista e o formulário mostram os dados persistidos, e a nova edição sobrevive a outra recarga', async () => {
    let refuse = true;
    const store = routeApi({ visits: [baseline, followUp], activities: [vitals] }, (path, init) => {
      if (path.startsWith('/studies/study-one/scheduled-visits')) return jsonResponse([]);
      return init?.method === 'PATCH' && refuse ? jsonResponse({ statusCode: 400, message: 'Dados inválidos para a visita.' }, 400) : null;
    });
    const first = render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');
    fill(dialog, /Nome da visita/, 'Consulta de triagem');
    fill(dialog, /Descrição da visita/, 'Descrição que não foi salva');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Dados inválidos para a visita.');
    expect(value(dialog, /Nome da visita/)).toBe('Consulta de triagem');
    expect(store.visits[0]).toMatchObject({ name: 'Consulta inicial', description: 'Realizada após a inclusão.' });

    const { view, article } = await reload(first, 'Consulta inicial');
    expect(screen.queryByText('Consulta de triagem')).toBeNull();
    expect(within(article).getByText('Realizada após a inclusão.')).toBeTruthy();
    expect(activityNames(article, 'Consulta inicial')).toEqual(['Coleta de sinais vitais']);
    const reopened = await openEdit('Consulta inicial');
    expect(value(reopened, /Nome da visita/)).toBe('Consulta inicial');
    expect(value(reopened, /Descrição da visita/)).toBe('Realizada após a inclusão.');
    expect(within(reopened).queryByRole('alert')).toBeNull();

    refuse = false;
    fill(reopened, /Nome da visita/, 'Consulta de triagem');
    fireEvent.click(within(reopened).getByRole('button', { name: 'Salvar alterações' }));
    await screen.findByText('Visita Consulta de triagem atualizada com sucesso.');

    const again = await reload(view, 'Consulta de triagem');
    expect(within(again.article).getByText('Realizada após a inclusão.')).toBeTruthy();
    expect(activityNames(again.article, 'Consulta de triagem')).toEqual(['Coleta de sinais vitais']);
    expect(screen.getByRole('article', { name: /Visita 2 Retorno/ })).toBeTruthy();
    expect(methodCalls('PATCH')).toHaveLength(2);
  });

  it('edição gravada com a conexão caindo na resposta: ao recarregar, mostra o que o backend salvou, sem reenviar', async () => {
    let store!: ReturnType<typeof routeApi>;
    store = routeApi({ visits: [baseline], activities: [vitals] }, (path, init) => {
      if (path.startsWith('/studies/study-one/scheduled-visits')) return jsonResponse([]);
      if (init?.method === 'PATCH') {
        Object.assign(store.visits[0], JSON.parse(String(init.body)));
        throw new TypeError('Failed to fetch');
      }
      return null;
    });
    const first = render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openEdit('Consulta inicial');
    fill(dialog, /Intervalo/, '10');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    await within(dialog).findByRole('alert');

    const { article } = await reload(first, 'Consulta inicial');
    expect(within(article).getByText('10 dias após a visita anterior')).toBeTruthy();
    const reopened = await openEdit('Consulta inicial');
    expect(value(reopened, /Intervalo/)).toBe('10');
    expect(methodCalls('PATCH')).toHaveLength(1);
  });

  it('atividade recusada: ao recarregar, mantém só as atividades anteriores e a nova tentativa aparece uma vez após outra recarga', async () => {
    let fail = true;
    const store = routeApi({ visits: [baseline], activities: [vitals] }, (path, init) => {
      if (path.startsWith('/studies/study-one/scheduled-visits')) return jsonResponse([]);
      return init?.method === 'POST' && fail ? jsonResponse({ message: 'Erro interno' }, 500) : null;
    });
    const first = render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openAddActivity('Consulta inicial');
    fill(dialog, /Nome da atividade/, 'Questionário simulado');
    fill(dialog, /^Tipo/, 'Questionário');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar atividade' }));
    await within(dialog).findByRole('alert');
    expect(value(dialog, /Nome da atividade/)).toBe('Questionário simulado');
    expect(store.activities).toHaveLength(1);

    const { view, article } = await reload(first, 'Consulta inicial');
    expect(activityNames(article, 'Consulta inicial')).toEqual(['Coleta de sinais vitais']);
    fail = false;
    const retry = await openAddActivity('Consulta inicial');
    expect(value(retry, /Nome da atividade/)).toBe('');
    expect(within(retry).queryByRole('alert')).toBeNull();
    fill(retry, /Nome da atividade/, 'Questionário simulado');
    fill(retry, /^Tipo/, 'Questionário');
    fireEvent.click(within(retry).getByRole('button', { name: 'Adicionar atividade' }));
    await screen.findByText('Atividade adicionada à visita Consulta inicial.');

    const again = await reload(view, 'Consulta inicial');
    await waitFor(() => expect(activityNames(again.article, 'Consulta inicial')).toEqual(['Coleta de sinais vitais', 'Questionário simulado']));
    expect(store.activities).toHaveLength(2);
  });

  it('atividade gravada com a conexão caindo e diálogo fechado sem nova tentativa: ao recarregar, aparece uma única vez', async () => {
    const store = routeApi({ visits: [baseline], activities: [vitals] }, noSchedule, () => true);
    const first = render(<StudyVisitsSection studyId="study-one" />);
    const dialog = await openAddActivity('Consulta inicial');
    fill(dialog, /Nome da atividade/, 'Questionário simulado');
    fill(dialog, /^Tipo/, 'Questionário');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar atividade' }));
    await within(dialog).findByRole('alert');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    const { article } = await reload(first, 'Consulta inicial');
    await waitFor(() => expect(activityNames(article, 'Consulta inicial')).toEqual(['Coleta de sinais vitais', 'Questionário simulado']));
    expect(store.activities).toHaveLength(2);
    expect(methodCalls('POST')).toHaveLength(1);
  });
});

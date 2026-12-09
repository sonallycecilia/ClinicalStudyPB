import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { UsersPage } from './UsersPage';
import type { User, WebUser } from '../types';

const { mockRequest, mockUseAuth } = vi.hoisted(() => ({
  mockRequest: vi.fn(),
  mockUseAuth: vi.fn(),
}));

vi.mock('../auth/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

const admin: WebUser = {
  id: 'admin-id',
  name: 'Ana Souza',
  email: 'ana@example.test',
  phone: '83999990000',
  role: 'Administrador',
  status: 'Ativo',
  createdAt: '2026-10-01T12:00:00.000Z',
};

const users: User[] = [
  admin,
  {
    id: 'researcher-id',
    name: 'Marina Costa',
    email: 'marina@example.test',
    phone: '83988887777',
    role: 'Pesquisador',
    status: 'Ativo',
    createdAt: '2026-10-02T12:00:00.000Z',
  },
];

const response = (body: unknown, ok = true) => ({
  ok,
  json: async () => body,
}) as Response;

function renderUsers() {
  return render(<UsersPage />);
}

beforeEach(() => {
  mockRequest.mockReset();
  mockRequest.mockResolvedValue(response(users));
  mockUseAuth.mockReturnValue({ accessToken: 'token', request: mockRequest, user: admin });
});

afterEach(() => cleanup());

describe('UsersPage', () => {
  it('carrega contas, apresenta os totais e permite buscar e filtrar por perfil', async () => {
    renderUsers();

    expect(await screen.findByText('Marina Costa')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith('/users');
    expect(screen.getByRole('region', { name: 'Resumo de contas' }).textContent).toContain('02');

    fireEvent.change(screen.getByPlaceholderText('Buscar por nome ou e-mail'), {
      target: { value: 'MARINA@EXAMPLE.TEST' },
    });
    expect(screen.getByText('Marina Costa')).toBeTruthy();
    expect(screen.queryByText('Ana Souza')).toBeNull();

    fireEvent.change(screen.getByLabelText('Filtrar por perfil'), {
      target: { value: 'Pesquisador' },
    });
    expect(screen.getByText('Marina Costa')).toBeTruthy();
    expect(screen.queryByText('Ana Souza')).toBeNull();
  });

  it('apresenta uma mensagem quando a listagem falha', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    renderUsers();

    expect((await screen.findByRole('status')).textContent).toContain(
      'Não foi possível carregar os usuários. Atualize a página para tentar novamente.',
    );
  });

  it('valida os campos obrigatórios antes de chamar a API', async () => {
    renderUsers();
    await screen.findByText('Marina Costa');
    fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: 'Al' } });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);

    expect((await screen.findByRole('alert')).textContent).toContain('Informe o nome completo.');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('cadastra usuário, fecha o formulário e atualiza a lista', async () => {
    const created: User = {
      id: 'new-user-id',
      name: 'Joana Teste',
      email: 'joana@example.test',
      phone: '(83) 98765-4321',
      role: 'Coordenador',
      status: 'Ativo',
      createdAt: '2026-10-03T12:00:00.000Z',
    };
    mockRequest.mockResolvedValueOnce(response(users));
    mockRequest.mockResolvedValueOnce(response(created));
    renderUsers();
    await screen.findByText('Marina Costa');

    fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: created.name } });
    fireEvent.change(screen.getByLabelText('E-mail *'), { target: { value: created.email } });
    fireEvent.change(screen.getByLabelText('Telefone *'), { target: { value: '83987654321' } });
    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'Senha123!' } });
    fireEvent.change(screen.getByLabelText('Perfil de acesso *'), { target: { value: 'Coordenador' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar usuário' }));

    expect(await screen.findByText(created.name)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Usuário cadastrado com sucesso.');
    expect(mockRequest).toHaveBeenLastCalledWith('/users', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining(created.email),
    }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cadastra conta Participante enviando o perfil aceito pela API', async () => {
    const created: User = {
      id: 'participant-id',
      name: 'Bruno Participante',
      email: 'bruno@example.test',
      phone: '(83) 91234-5678',
      role: 'Participante',
      status: 'Ativo',
      createdAt: '2026-10-04T12:00:00.000Z',
    };
    mockRequest.mockResolvedValueOnce(response(users));
    mockRequest.mockResolvedValueOnce(response(created));
    renderUsers();
    await screen.findByText('Marina Costa');

    fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: created.name } });
    fireEvent.change(screen.getByLabelText('E-mail *'), { target: { value: created.email } });
    fireEvent.change(screen.getByLabelText('Telefone *'), { target: { value: '83912345678' } });
    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'Senha123!' } });
    fireEvent.change(screen.getByLabelText(/Perfil de acesso/), { target: { value: 'Participante' } });

    expect(screen.getByText(/acessam somente o aplicativo mobile/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar usuário' }));

    expect(await screen.findByText(created.name)).toBeTruthy();
    const [, init] = mockRequest.mock.lastCall as [string, RequestInit];
    expect(mockRequest.mock.lastCall?.[0]).toBe('/users');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toMatchObject({ email: created.email, role: 'Participante', password: 'Senha123!' });
    expect(screen.getByRole('status').textContent).toContain('Usuário cadastrado com sucesso.');
  });

  it('exibe validação de e-mail duplicado e mantém o formulário preenchido', async () => {
    mockRequest.mockResolvedValueOnce(response(users));
    mockRequest.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ message: 'Já existe uma conta com este e-mail.' }) } as Response);
    renderUsers();
    await screen.findByText('Marina Costa');

    fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: 'Outra Marina' } });
    fireEvent.change(screen.getByLabelText('E-mail *'), { target: { value: 'marina@example.test' } });
    fireEvent.change(screen.getByLabelText('Telefone *'), { target: { value: '83912345678' } });
    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'Senha123!' } });
    fireEvent.change(screen.getByLabelText(/Perfil de acesso/), { target: { value: 'Participante' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar usuário' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Já existe uma conta com este e-mail. Informe outro e-mail.');
    const emailInput = screen.getByLabelText('E-mail *') as HTMLInputElement;
    expect(emailInput.getAttribute('aria-invalid')).toBe('true');
    expect(emailInput.value).toBe('marina@example.test');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getAllByText('Marina Costa')).toHaveLength(1);

    fireEvent.change(emailInput, { target: { value: 'outra@example.test' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('edita uma conta e mostra falha de API sem atualizar a lista', async () => {
    mockRequest.mockResolvedValueOnce(response(users));
    mockRequest.mockResolvedValueOnce(response({ message: 'E-mail já utilizado.' }, false));
    renderUsers();
    await screen.findByText('Marina Costa');
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[1]!);
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: 'Marina Atualizada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect((await screen.findByRole('alert')).textContent).toContain('E-mail já utilizado.');
    expect(mockRequest).toHaveBeenLastCalledWith('/users/researcher-id', expect.objectContaining({
      method: 'PATCH',
    }));
  });

  it('edita uma conta com sucesso e atualiza a linha exibida', async () => {
    const updated: User = { ...users[1]!, name: 'Marina Atualizada' };
    mockRequest.mockResolvedValueOnce(response(users));
    mockRequest.mockResolvedValueOnce(response(updated));
    renderUsers();
    await screen.findByText('Marina Costa');
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[1]!);
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: updated.name } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByText(updated.name)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Alterações salvas com sucesso.');
    expect(mockRequest).toHaveBeenLastCalledWith('/users/researcher-id', expect.objectContaining({
      method: 'PATCH',
    }));
  });

  it('impede que o administrador inative a própria conta', async () => {
    renderUsers();
    await screen.findByText('Ana Souza');
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar' })[0]!);
    fireEvent.change(screen.getByLabelText('Situação da conta *'), { target: { value: 'Inativo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Não é permitido inativar a própria conta.');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('permite cancelar a confirmação de exclusão sem chamar a API', async () => {
    renderUsers();
    await screen.findByText('Marina Costa');
    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir' })[1]!);
    expect(screen.getByRole('dialog', { name: 'Excluir usuário?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Marina Costa')).toBeTruthy();
  });

  it('exclui a conta somente após confirmação e retira a linha da lista', async () => {
    mockRequest.mockResolvedValueOnce(response(users));
    mockRequest.mockResolvedValueOnce(response({ message: 'Conta excluída com sucesso.' }));
    renderUsers();
    await screen.findByText('Marina Costa');
    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir' })[1]!);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir usuário' }));

    await waitFor(() => expect(screen.queryByText('Marina Costa')).toBeNull());
    expect(screen.getByRole('status').textContent).toContain('Conta excluída com sucesso.');
    expect(mockRequest).toHaveBeenLastCalledWith('/users/researcher-id', expect.objectContaining({
      method: 'DELETE',
    }));
  });

  it('não permite iniciar exclusão da própria conta administrativa', async () => {
    renderUsers();
    await screen.findByText('Ana Souza');
    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir' })[0]!);

    expect(screen.queryByRole('dialog', { name: 'Excluir usuário?' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('você não pode excluir a própria conta');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
});

describe('UsersPage — perfil após falha e após recarregar (S4-W1-05)', () => {
  type Reply = { status: number; body: unknown } | 'offline';
  let stored: User[];
  let nextPost: Reply | null;
  let nextPatch: Reply | null;
  const reply = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

  beforeEach(() => {
    stored = users.map((entry) => ({ ...entry }));
    nextPost = null;
    nextPatch = null;
    mockRequest.mockReset().mockImplementation(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url === '/users' && method === 'GET') return reply(200, stored.map((entry) => ({ ...entry })));
      const body = init?.body ? JSON.parse(init.body as string) as Partial<User> : {};
      if (url === '/users' && method === 'POST') {
        const forced = nextPost;
        nextPost = null;
        if (forced === 'offline') throw new TypeError('Failed to fetch');
        if (forced) return reply(forced.status, forced.body);
        if (stored.some((entry) => entry.email === body.email)) return reply(409, { message: 'Já existe uma conta com este e-mail.' });
        const created = { id: `user-${stored.length + 1}`, name: body.name!, email: body.email!, phone: body.phone!, role: body.role!, status: 'Ativo', createdAt: '2026-12-09T12:00:00.000Z' } as User;
        stored.push(created);
        return reply(201, created);
      }
      if (url.startsWith('/users/') && method === 'PATCH') {
        const forced = nextPatch;
        nextPatch = null;
        if (forced === 'offline') throw new TypeError('Failed to fetch');
        if (forced) return reply(forced.status, forced.body);
        const id = url.slice('/users/'.length);
        stored = stored.map((entry) => entry.id === id ? { ...entry, ...body } as User : entry);
        return reply(200, stored.find((entry) => entry.id === id));
      }
      throw new Error(`Requisição inesperada: ${method} ${url}`);
    });
  });

  const postCalls = () => mockRequest.mock.calls.filter(([url, init]) => url === '/users' && (init as RequestInit | undefined)?.method === 'POST');
  const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;
  async function reload(view: ReturnType<typeof render>) {
    view.unmount();
    const next = renderUsers();
    await screen.findByText('Marina Costa');
    return next;
  }
  function fillParticipant(email: string) {
    fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: 'Bruno Participante' } });
    fireEvent.change(screen.getByLabelText('E-mail *'), { target: { value: email } });
    fireEvent.change(screen.getByLabelText('Telefone *'), { target: { value: '83912345678' } });
    fireEvent.change(screen.getByLabelText(/Senha/), { target: { value: 'Senha123!' } });
    fireEvent.change(screen.getByLabelText(/Perfil de acesso/), { target: { value: 'Participante' } });
  }

  it('após o 409, corrige o e-mail, cadastra uma única conta e a recarga mostra o perfil Participante vindo da API', async () => {
    const view = renderUsers();
    await screen.findByText('Marina Costa');
    fillParticipant('marina@example.test');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar usuário' }));
    await screen.findByText('Já existe uma conta com este e-mail. Informe outro e-mail.');
    expect((screen.getByLabelText(/Perfil de acesso/) as HTMLSelectElement).value).toBe('Participante');
    expect((screen.getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe('Bruno Participante');

    fireEvent.change(screen.getByLabelText('E-mail *'), { target: { value: 'bruno@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar usuário' }));
    await screen.findByText('Usuário cadastrado com sucesso.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(postCalls()).toHaveLength(2);
    expect(stored.filter((entry) => entry.name === 'Bruno Participante')).toHaveLength(1);

    await reload(view);
    const row = rowOf('Bruno Participante');
    expect(row.textContent).toContain('bruno@example.test');
    expect(row.textContent).toContain('Participante');
    expect(row.textContent).toContain('Ativo');
    expect(screen.getAllByText('Bruno Participante')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Filtrar por perfil'), { target: { value: 'Participante' } });
    expect(screen.queryByText('Marina Costa')).toBeNull();
    expect(screen.getByText('Bruno Participante')).toBeTruthy();
  });

  it('com falha de conexão, mantém o formulário preenchido sem detalhe técnico e a recarga não mostra conta criada', async () => {
    nextPost = 'offline';
    const view = renderUsers();
    await screen.findByText('Marina Costa');
    fillParticipant('bruno@example.test');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar usuário' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Não foi possível comunicar com o servidor. Tente novamente.');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect((screen.getByLabelText('E-mail *') as HTMLInputElement).value).toBe('bruno@example.test');
    expect((screen.getByLabelText(/Perfil de acesso/) as HTMLSelectElement).value).toBe('Participante');
    expect((screen.getByRole('button', { name: 'Cadastrar usuário' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole('row', { name: /Bruno Participante/ })).toBeNull();

    await reload(view);
    expect(screen.queryByText('Bruno Participante')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('com recusa da API ao trocar o perfil, mantém o valor digitado e a recarga mostra o perfil persistido', async () => {
    nextPatch = { status: 400, body: { message: ['role must be one of the following values'] } };
    const view = renderUsers();
    await screen.findByText('Marina Costa');
    fireEvent.click(within(rowOf('Marina Costa')).getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText(/Perfil de acesso/), { target: { value: 'Coordenador' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect((await screen.findByRole('alert')).textContent).toContain('role must be one of the following values');
    expect((screen.getByLabelText(/Perfil de acesso/) as HTMLSelectElement).value).toBe('Coordenador');
    expect(rowOf('Marina Costa').textContent).toContain('Pesquisador');

    await reload(view);
    expect(rowOf('Marina Costa').textContent).toContain('Pesquisador');
    expect(rowOf('Marina Costa').textContent).not.toContain('Coordenador');

    fireEvent.click(within(rowOf('Marina Costa')).getByRole('button', { name: 'Editar' }));
    expect((screen.getByLabelText(/Perfil de acesso/) as HTMLSelectElement).value).toBe('Pesquisador');
    fireEvent.change(screen.getByLabelText(/Perfil de acesso/), { target: { value: 'Coordenador' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await screen.findByText('Alterações salvas com sucesso.');
    expect(rowOf('Marina Costa').textContent).toContain('Coordenador');
  });
});

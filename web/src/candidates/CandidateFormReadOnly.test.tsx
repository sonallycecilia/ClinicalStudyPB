import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CandidateForm, type CandidateAccountsState, type CandidateStudiesState } from './CandidateForm';

const studies: CandidateStudiesState = { status: 'ready', options: [{ id: 'study-1', title: 'Sono' }] };
const accounts: CandidateAccountsState = { status: 'ready', selection: { people: [
  { id: 'u1', name: 'Ana Souza', email: 'ana@example.test' }, { id: 'u2', name: 'Ana Souza', email: 'ana.outra@example.test' },
] } };
afterEach(cleanup);

describe('CandidateForm — nome e e-mail da conta somente leitura (D03, S3C-W2-01)', () => {
  it('preenche nome e e-mail pela conta e não permite editá-los', () => {
    render(<CandidateForm studies={studies} accounts={accounts} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const name = screen.getByLabelText(/Nome completo/) as HTMLInputElement;
    const email = screen.getByLabelText('E-mail (opcional)') as HTMLInputElement;
    expect(name.readOnly).toBe(true);
    expect(email.readOnly).toBe(true);
    fireEvent.change(screen.getByLabelText(/Conta participante/), { target: { value: 'u2' } });
    expect(name.value).toBe('Ana Souza');
    expect(email.value).toBe('ana.outra@example.test');
  });

  it('limpa nome e e-mail ao desfazer a seleção e volta a bloquear o envio', () => {
    const onSubmit = vi.fn();
    render(<CandidateForm studies={studies} accounts={accounts} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Conta participante/), { target: { value: 'u1' } });
    fireEvent.change(screen.getByLabelText(/^Estudo/), { target: { value: 'study-1' } });
    fireEvent.change(screen.getByLabelText(/Conta participante/), { target: { value: '' } });
    expect((screen.getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('E-mail (opcional)') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar candidato' }));
    expect(screen.getByText('Selecione uma conta participante.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('envia o id_usuario escolhido com os dados da conta', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<CandidateForm studies={studies} accounts={accounts} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Conta participante/), { target: { value: 'u2' } });
    fireEvent.change(screen.getByLabelText(/^Estudo/), { target: { value: 'study-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar candidato' }));
    await screen.findByText('Candidato cadastrado com sucesso.');
    expect(onSubmit).toHaveBeenCalledWith({ id_estudo: 'study-1', id_usuario: 'u2', nome: 'Ana Souza', email: 'ana.outra@example.test', status_recrutamento: 'Novo' });
  });
});

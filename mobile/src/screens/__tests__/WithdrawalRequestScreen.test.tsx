import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedHttpClient } from '../../api/http';
import type { ParticipantStudy } from '../../studies/participantStudiesApi';
import type { ParticipantWithdrawalRequest } from '../../withdrawal/participantWithdrawalApi';
import WithdrawalRequestScreen from '../WithdrawalRequestScreen';

const client: AuthenticatedHttpClient = { get: async () => null, post: async () => ({}) };
const mockUseAuth = jest.fn(() => ({ client }));
const mockGet = jest.fn<(client: AuthenticatedHttpClient, participation: ParticipantStudy) => Promise<ParticipantWithdrawalRequest | null>>();
const mockRequest = jest.fn<(client: AuthenticatedHttpClient, participation: ParticipantStudy, reason: string | null) => Promise<ParticipantWithdrawalRequest>>();
let mockWithdrawalEnabled = true;

jest.mock('../../auth/AuthContext', () => ({ useAuth: () => mockUseAuth() }));
jest.mock('../../components/DashboardScaffold', () => ({
  DashboardScaffold: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('../../components/Icon', () => ({ Icon: () => null }));
jest.mock('expo-router', () => {
  const actual = jest.requireActual<typeof import('expo-router')>('expo-router');
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useFocusEffect: (effect: () => void | (() => void)) => React.useEffect(effect, [effect]),
  };
});
jest.mock('../../withdrawal/participantWithdrawalApi', () => ({
  ...jest.requireActual<typeof import('../../withdrawal/participantWithdrawalApi')>('../../withdrawal/participantWithdrawalApi'),
  participantWithdrawalService: {
    get simulated() { return mockWithdrawalEnabled; },
    getForParticipation: (session: AuthenticatedHttpClient, selected: ParticipantStudy) => mockGet(session, selected),
    requestWithdrawal: (session: AuthenticatedHttpClient, selected: ParticipantStudy, reason: string | null) => mockRequest(session, selected, reason),
  },
}));

const participation: ParticipantStudy = {
  participationId: 'participation-selected',
  participationStatus: 'Ativo',
  includedAt: '2026-12-01',
  withdrawnAt: null,
  study: {
    id: 'study-selected',
    code: 'EST-SELECTED',
    title: 'Estudo Selecionado',
    objective: 'Objetivo do estudo.',
    startDate: '2026-12-01',
    endDate: '2027-12-01',
    status: 'recrutamento',
    researcher: 'Pesquisadora',
  },
};

const pendingRequest: ParticipantWithdrawalRequest = {
  requestId: 91,
  studyId: 'study-selected',
  participationId: 'participation-selected',
  requestStatus: 'Pendente',
  requestedAt: '2026-12-03T12:00:00.000Z',
  completedAt: null,
  reason: null,
  participationStatus: 'Ativo',
};

const completedRequest: ParticipantWithdrawalRequest = {
  ...pendingRequest,
  requestStatus: 'Efetivada',
  completedAt: '2026-12-04T12:00:00.000Z',
  participationStatus: 'Retirado',
};

beforeEach(() => {
  mockWithdrawalEnabled = true;
  mockGet.mockReset().mockResolvedValue(null);
  mockRequest.mockReset().mockResolvedValue(pendingRequest);
  mockUseAuth.mockReturnValue({ client });
});

async function openScreen(selected = participation, onBack = jest.fn()) {
  const result = await render(<WithdrawalRequestScreen participation={selected} onBack={onBack} />);
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  return { ...result, onBack };
}

describe('Solicitação de retirada voluntária', () => {
  it('mostra carregamento enquanto consulta o estado inicial', async () => {
    let resolve!: (value: ParticipantWithdrawalRequest | null) => void;
    mockGet.mockReturnValue(new Promise(done => { resolve = done; }));
    await render(<WithdrawalRequestScreen participation={participation} onBack={jest.fn()} />);
    expect(screen.getByLabelText('Carregando estado da solicitação')).toBeTruthy();
    await act(async () => { resolve(null); });
    expect(await screen.findByRole('button', { name: 'Revisar solicitação' })).toBeTruthy();
  });

  it('consulta o estado real antes de oferecer confirmação', async () => {
    mockWithdrawalEnabled = false;
    await openScreen();
    expect(await screen.findByRole('button', { name: 'Revisar solicitação' })).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith(client, participation);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('identifica o estudo e pede confirmação antes de enviar', async () => {
    await openScreen();
    expect(await screen.findByText('Estudo Selecionado')).toBeTruthy();
    expect(screen.getByText('EST-SELECTED')).toBeTruthy();
    expect(screen.getByLabelText('Motivo (opcional)')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar solicitação' }));
    expect(screen.getByText('Confirme a solicitação')).toBeTruthy();
    expect(screen.getByText(/encaminhado ao coordenador para decisão/)).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('cancela a confirmação sem enviar e volta ao estudo selecionado', async () => {
    const { onBack } = await openScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar solicitação' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancelar e voltar ao estudo' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('envia uma vez, mostra carregamento e mantém a participação ativa enquanto pendente', async () => {
    let resolve!: (value: ParticipantWithdrawalRequest) => void;
    mockRequest.mockReturnValue(new Promise(done => { resolve = done; }));
    await openScreen();
    await fireEvent.changeText(screen.getByLabelText('Motivo (opcional)'), '  Motivo fictício.  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar solicitação' }));
    const confirm = screen.getByRole('button', { name: 'Confirmar solicitação' });
    await act(async () => {
      fireEvent.press(confirm);
      fireEvent.press(confirm);
    });
    expect(screen.getByRole('button', { name: 'Enviando solicitação…' }).props.accessibilityState)
      .toEqual({ disabled: true, busy: true });
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest).toHaveBeenCalledWith(client, participation, 'Motivo fictício.');
    await act(async () => { resolve(pendingRequest); });
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    expect(screen.getByText('Pendente')).toBeTruthy();
    expect(screen.getByText('Situação da participação: Ativo')).toBeTruthy();
    expect(screen.getByText(/pedido está pendente de decisão/)).toBeTruthy();
  });

  it('mantém a pendência quando a atualização ainda não traz decisão', async () => {
    mockGet.mockResolvedValueOnce(pendingRequest).mockResolvedValueOnce(pendingRequest);
    await openScreen();
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Atualizar estado da solicitação' }));
    expect(await screen.findByText('Pendente')).toBeTruthy();
    expect(screen.getByText('Situação da participação: Ativo')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('mostra a decisão efetivada retornada na atualização sem reenviar o pedido', async () => {
    mockGet.mockResolvedValueOnce(pendingRequest).mockResolvedValueOnce(completedRequest);
    await openScreen();
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Atualizar estado da solicitação' }));
    expect(await screen.findByText('Retirada efetivada')).toBeTruthy();
    expect(screen.getByText('ESTADO DA SOLICITAÇÃO')).toBeTruthy();
    expect(screen.getByText('Situação da participação: Retirado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar solicitação' })).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('não oferece nova solicitação quando já existe um pedido pendente', async () => {
    mockGet.mockResolvedValue(pendingRequest);
    await openScreen();
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revisar solicitação' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Atualizar estado da solicitação' })).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('preserva estudo e motivo quando o envio falha e permite tentar de novo', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Falha simulada no envio.')).mockResolvedValueOnce(pendingRequest);
    await openScreen();
    await fireEvent.changeText(screen.getByLabelText('Motivo (opcional)'), 'Motivo ainda disponível.');
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar solicitação' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar solicitação' }));
    expect(await screen.findByText('Falha simulada no envio.')).toBeTruthy();
    expect(screen.getByText('Estudo Selecionado')).toBeTruthy();
    expect(screen.getByText('Motivo ainda disponível.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar solicitação' }));
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('trata falha de consulta sem permitir um novo envio até recuperar o estado', async () => {
    mockGet.mockRejectedValueOnce(new Error('Falha ao atualizar estado.')).mockResolvedValueOnce(null);
    await openScreen();
    expect(await screen.findByText('Falha ao atualizar estado.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revisar solicitação' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('button', { name: 'Revisar solicitação' })).toBeTruthy();
  });

  it('preserva a pendência visível quando uma atualização falha', async () => {
    mockGet.mockResolvedValueOnce(pendingRequest).mockRejectedValueOnce(new Error('Falha ao atualizar.'));
    await openScreen();
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Atualizar estado da solicitação' }));
    expect(await screen.findByText('Falha ao atualizar.')).toBeTruthy();
    expect(screen.getByText('Pendente')).toBeTruthy();
    expect(screen.getByText('Situação da participação: Ativo')).toBeTruthy();
  });

  it('não envia quando o estudo não tem dados suficientes para identificação', async () => {
    const incomplete = {
      ...participation,
      study: { ...participation.study, title: '', code: '' },
    };
    await openScreen(incomplete);
    expect(await screen.findByText(/Não é possível identificar o estudo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revisar solicitação' })).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('rejeita uma resposta de solicitação pertencente a outra participação', async () => {
    mockGet.mockResolvedValue({ ...pendingRequest, participationId: 'another-participation' });
    await openScreen();
    expect(await screen.findByText('O serviço retornou dados inválidos para esta participação.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Atualizar estado da solicitação' })).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('não oferece solicitação para participação já retirada sem pedido', async () => {
    await openScreen({ ...participation, participationStatus: 'Retirado', withdrawnAt: '2026-12-04' });
    expect(await screen.findByText('Participação não ativa')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revisar solicitação' })).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('apresenta o pedido encerrado pela retirada direta registrada pela equipe (DV-04)', async () => {
    mockGet.mockResolvedValue({
      ...pendingRequest,
      requestStatus: 'Encerrada por retirada direta',
      completedAt: '2026-12-04T15:30:00.000Z',
      participationStatus: 'Retirado',
    });
    await openScreen({ ...participation, participationStatus: 'Retirado', withdrawnAt: '2026-12-04' });

    expect(await screen.findByText('Participação retirada')).toBeTruthy();
    expect(screen.getByText('Encerrada por retirada direta')).toBeTruthy();
    expect(screen.getByText('Situação da participação: Retirado')).toBeTruthy();
    expect(screen.getByText(/registrou a sua retirada antes da decisão do pedido/)).toBeTruthy();
    expect(screen.queryByText(/continua ativa/)).toBeNull();
    expect(screen.queryByText(/continua registrada como pendente/)).toBeNull();
    expect(screen.queryByText('Retirada solicitada')).toBeNull();
    expect(screen.queryByText('O serviço retornou dados inválidos para esta participação.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revisar solicitação' })).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('apresenta a participação retirada por RF16 com o pedido RF20 ainda pendente (I-02)', async () => {
    mockGet.mockResolvedValue({ ...pendingRequest, participationStatus: 'Retirado' });
    await openScreen({ ...participation, participationStatus: 'Retirado', withdrawnAt: '2026-12-04' });

    expect(await screen.findByText('Participação retirada')).toBeTruthy();
    expect(screen.getByText('Pendente')).toBeTruthy();
    expect(screen.getByText('Situação da participação: Retirado')).toBeTruthy();
    expect(screen.getByText(/já foi encerrada/)).toBeTruthy();
    expect(screen.queryByText(/continua ativa/)).toBeNull();
    expect(screen.queryByText('Retirada solicitada')).toBeNull();
    expect(screen.queryByText('O serviço retornou dados inválidos para esta participação.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revisar solicitação' })).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

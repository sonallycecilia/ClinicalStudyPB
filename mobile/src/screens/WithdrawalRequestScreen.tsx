import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ParticipantStudy } from '../studies/participantStudiesApi';
import { DashboardScaffold } from '../components/DashboardScaffold';
import { Icon } from '../components/Icon';
import { colors, shadows, useTypography } from '../ui/theme';
import { useAuth } from '../auth/AuthContext';
import { useParticipantWithdrawal } from '../withdrawal/useParticipantWithdrawal';
import { CLOSED_BY_DIRECT_WITHDRAWAL, type ParticipantWithdrawalRequest } from '../withdrawal/participantWithdrawalApi';

export default function WithdrawalRequestScreen({ participation, onBack }: {
  participation: ParticipantStudy;
  onBack: () => void;
}) {
  const { client } = useAuth();
  const withdrawal = useParticipantWithdrawal(client, participation);
  const [step, setStep] = useState<'form' | 'review'>('form');
  const [reason, setReason] = useState('');
  const type = useTypography();
  const identifiable = Boolean(
    participation.participationId.trim()
    && participation.study.id.trim()
    && participation.study.code.trim()
    && participation.study.title.trim(),
  );
  const request = withdrawal.state.kind === 'success' ? withdrawal.state.request
    : withdrawal.state.kind === 'error' ? withdrawal.state.previous : null;

  return <DashboardScaffold activeTab="studies">
    <View style={styles.screen}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
        <Icon name="arrowLeft" size={16} color={colors.brand} />
        <Text style={[styles.backText, type.extraBold]}>Voltar ao estudo</Text>
      </Pressable>
      <Text style={[styles.eyebrow, type.extraBold]}>RF20</Text>
      <Text accessibilityRole="header" style={[styles.title, type.extraBold]}>Retirada do estudo</Text>

      <View style={styles.studyCard}>
        <Text style={[styles.studyLabel, type.extraBold]}>ESTUDO SELECIONADO</Text>
        <Text style={[styles.studyTitle, type.extraBold]}>{participation.study.title || 'Estudo não identificado'}</Text>
        {!!participation.study.code && <Text style={[styles.studyCode, type.medium]}>{participation.study.code}</Text>}
      </View>

      {!identifiable ? (
        <Text accessibilityRole="alert" style={[styles.error, type.medium]}>
          Não é possível identificar o estudo e a participação selecionados. Nenhuma solicitação foi enviada.
        </Text>
      ) : request ? (
        <RequestStatus request={request} refreshing={withdrawal.refreshing} onRefresh={() => void withdrawal.refresh()}
          error={withdrawal.state.kind === 'error' ? withdrawal.state.message : null} type={type} />
      ) : withdrawal.state.kind === 'loading' ? (
        <View accessibilityLabel="Carregando estado da solicitação" accessibilityRole="progressbar" style={styles.loading}>
          <ActivityIndicator color={colors.brand} />
          <Text style={[styles.body, type.medium]}>Consultando solicitação de retirada…</Text>
        </View>
      ) : withdrawal.state.kind === 'error' ? (
        <View style={styles.notice}>
          <Text accessibilityRole="alert" style={[styles.error, type.medium]}>{withdrawal.state.message}</Text>
          <ActionButton label="Tentar novamente" onPress={() => void withdrawal.refresh()} type={type} />
        </View>
      ) : participation.participationStatus !== 'Ativo' ? (
        <View style={styles.notice}>
          <Text style={[styles.sectionTitle, type.extraBold]}>Participação não ativa</Text>
          <Text style={[styles.body, type.regular]}>Não é possível criar uma nova solicitação para esta participação.</Text>
        </View>
      ) : step === 'form' ? (
        <>
          <View style={styles.notice}>
            <Icon name="alert" size={24} color={colors.alertDark} />
            <Text style={[styles.sectionTitle, type.extraBold]}>Sua participação é voluntária</Text>
            <Text style={[styles.body, type.regular]}>
              Você pode solicitar a retirada a qualquer momento. O pedido será encaminhado ao coordenador para decisão; enviar o pedido não encerra sua participação.
            </Text>
          </View>
          <View style={styles.reasonGroup}>
            <Text style={[styles.reasonLabel, type.bold]}>Conte-nos o motivo, se desejar</Text>
            <TextInput accessibilityLabel="Motivo (opcional)" value={reason} onChangeText={setReason}
              placeholder="Escreva um motivo, se desejar" placeholderTextColor={colors.placeholder}
              maxLength={500} multiline textAlignVertical="top" style={[styles.input, type.regular]} />
            <Text style={[styles.counter, type.medium]}>{reason.length}/500</Text>
          </View>
          <View style={styles.actions}>
            <ActionButton label="Revisar solicitação" onPress={() => setStep('review')} type={type} destructive />
            <ActionButton label="Cancelar e voltar ao estudo" onPress={onBack} type={type} secondary />
          </View>
        </>
      ) : (
        <>
          <View style={styles.reviewCard}>
            <Icon name="studies" size={26} color={colors.brand} />
            <Text style={[styles.sectionTitle, type.extraBold]}>Confirme a solicitação</Text>
            <Text style={[styles.body, type.regular]}>
              Você está solicitando a retirada voluntária do estudo {participation.study.title}.
            </Text>
            <Text style={[styles.body, styles.reviewEmphasis, type.semibold]}>
              O pedido será encaminhado ao coordenador para decisão. Sua participação continuará ativa até a retirada ser efetivada.
            </Text>
            <Text style={[styles.reasonSummary, type.medium]}>
              {reason.trim() || 'Nenhum motivo informado.'}
            </Text>
          </View>
          {!!withdrawal.submitError && <Text accessibilityRole="alert" style={[styles.error, type.medium]}>{withdrawal.submitError}</Text>}
          <View style={styles.actions}>
            <ActionButton label={withdrawal.sending ? 'Enviando solicitação…' : 'Confirmar solicitação'}
              onPress={() => void withdrawal.submit(reason)} type={type} destructive disabled={withdrawal.sending}
              busy={withdrawal.sending} />
            <ActionButton label="Cancelar e voltar ao estudo" onPress={onBack} type={type} secondary disabled={withdrawal.sending} />
          </View>
        </>
      )}
    </View>
  </DashboardScaffold>;
}

function RequestStatus({ request, refreshing, onRefresh, error, type }: {
  request: ParticipantWithdrawalRequest;
  refreshing: boolean;
  onRefresh: () => void;
  error: string | null;
  type: ReturnType<typeof useTypography>;
}) {
  const effective = request.requestStatus === 'Efetivada';
  // DV-04: a equipe registrou a retirada direta (RF16) e a API encerrou o pedido.
  const closedByTeam = request.requestStatus === CLOSED_BY_DIRECT_WITHDRAWAL;
  // APIs anteriores à DV-04: o pedido seguia Pendente com a participação já encerrada.
  const withdrawnWhilePending = !effective && !closedByTeam && request.participationStatus === 'Retirado';
  return <View style={styles.statusGroup}>
    <View style={[styles.statusCard, (effective || closedByTeam || withdrawnWhilePending) && styles.effectiveCard]}>
      <Text style={[styles.statusEyebrow, type.extraBold]}>ESTADO DA SOLICITAÇÃO</Text>
      <Text accessibilityRole="header" style={[styles.sectionTitle, type.extraBold]}>
        {effective ? 'Retirada efetivada' : closedByTeam || withdrawnWhilePending ? 'Participação retirada' : 'Retirada solicitada'}
      </Text>
      <Text style={[styles.statusValue, type.extraBold]}>{request.requestStatus}</Text>
      <Text style={[styles.body, type.regular]}>
        {effective
        ? 'O coordenador efetivou a retirada desta participação.'
        : closedByTeam
          ? 'A equipe do estudo registrou a sua retirada antes da decisão do pedido. A solicitação foi encerrada e não é necessário enviar um novo pedido.'
          : withdrawnWhilePending
            ? 'Sua participação neste estudo já foi encerrada pela equipe do estudo. A solicitação continua registrada como pendente e não é necessário enviar um novo pedido.'
            : 'O pedido está pendente de decisão do coordenador. Sua participação continua ativa.'}
      </Text>
      <Text style={[styles.participationStatus, type.bold]}>
        Situação da participação: {request.participationStatus}
      </Text>
    </View>
    {!!error && <Text accessibilityRole="alert" style={[styles.error, type.medium]}>{error}</Text>}
    <ActionButton label={refreshing ? 'Atualizando estado…' : 'Atualizar estado da solicitação'}
      onPress={onRefresh} type={type} secondary disabled={refreshing} busy={refreshing} />
  </View>;
}

function ActionButton({ label, onPress, type, destructive = false, secondary = false, disabled = false, busy = false }: {
  label: string;
  onPress: () => void;
  type: ReturnType<typeof useTypography>;
  destructive?: boolean;
  secondary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, busy }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [
      styles.actionButton,
      destructive && styles.destructiveButton,
      secondary && styles.secondaryButton,
      pressed && !disabled && styles.pressed,
      disabled && styles.disabled,
    ]}>
    {busy && <ActivityIndicator size="small" color={destructive ? colors.white : colors.brand} />}
    <Text style={[styles.actionText, type.extraBold, destructive && styles.destructiveText,
      secondary && styles.secondaryText]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { gap: 16 },
  back: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 16 },
  backText: { color: colors.brand, fontSize: 14 },
  eyebrow: { color: colors.alertDark, fontSize: 11, letterSpacing: 1.5, marginTop: 4 },
  title: { color: colors.ink, fontSize: 24, lineHeight: 32, marginTop: -12 },
  studyCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 16 },
  studyLabel: { color: colors.muted, fontSize: 10, letterSpacing: 1.2 },
  studyTitle: { color: colors.ink, fontSize: 15, lineHeight: 22, marginTop: 6 },
  studyCode: { color: colors.muted, fontSize: 12, marginTop: 4 },
  notice: { backgroundColor: colors.alertPale, borderColor: colors.alertLine, borderWidth: 1,
    borderRadius: 22, padding: 20, gap: 10 },
  sectionTitle: { color: colors.ink, fontSize: 18, lineHeight: 26 },
  body: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  reasonGroup: { gap: 8 },
  reasonLabel: { color: colors.ink, fontSize: 14 },
  input: { minHeight: 120, borderWidth: 1, borderColor: colors.line, borderRadius: 16,
    backgroundColor: colors.white, color: colors.ink, fontSize: 14, lineHeight: 22, padding: 14 },
  counter: { color: colors.placeholder, fontSize: 11, textAlign: 'right' },
  actions: { gap: 8, marginTop: 'auto', paddingTop: 8 },
  actionButton: { minHeight: 50, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.brand },
  destructiveButton: { backgroundColor: colors.alertDark, boxShadow: '0px 12px 28px -12px rgba(200, 60, 68, 0.45)' },
  secondaryButton: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
  actionText: { color: colors.white, fontSize: 14, textAlign: 'center' },
  destructiveText: { color: colors.white },
  secondaryText: { color: colors.brand, fontSize: 13 },
  reviewCard: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1,
    borderRadius: 22, padding: 20, gap: 10, boxShadow: shadows.card },
  reviewEmphasis: { color: colors.ink },
  reasonSummary: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 4 },
  loading: { minHeight: 100, borderRadius: 22, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  statusGroup: { gap: 12 },
  statusCard: { backgroundColor: colors.preparation, borderColor: colors.preparationLine, borderWidth: 1,
    borderRadius: 22, padding: 20, gap: 8 },
  effectiveCard: { backgroundColor: colors.successSoft, borderColor: colors.brandSoft },
  statusEyebrow: { color: colors.muted, fontSize: 10, letterSpacing: 1.2 },
  statusValue: { alignSelf: 'flex-start', color: colors.preparationDark, fontSize: 13,
    backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  participationStatus: { color: colors.ink, fontSize: 13, marginTop: 4 },
  error: { color: colors.alert, backgroundColor: colors.alertPale, borderRadius: 12,
    padding: 12, fontSize: 13, lineHeight: 20 },
});

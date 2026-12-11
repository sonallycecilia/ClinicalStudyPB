import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { DashboardScaffold } from '../components/DashboardScaffold';
import { Icon } from '../components/Icon';
import { StudyBadge, StudyDates } from '../components/StudyCard';
import { StudyConsentTerm } from '../components/StudyConsentTerm';
import { StudyStates } from '../components/StudyStates';
import { useParticipantStudyConsent } from '../consent/useParticipantStudyConsent';
import { useParticipantStudies } from '../studies/useParticipantStudies';
import { colors, shadows, useTypography } from '../ui/theme';
import { useState } from 'react';
import { useParticipantWithdrawal, type ParticipantWithdrawalState } from '../withdrawal/useParticipantWithdrawal';
import { CLOSED_BY_DIRECT_WITHDRAWAL } from '../withdrawal/participantWithdrawalApi';
import type { ParticipantStudy } from '../studies/participantStudiesApi';
import type { AuthenticatedHttpClient } from '../api/http';

export default function StudyDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const { state, retry } = useParticipantStudies();
  const [openedAfterAcceptance, setOpenedAfterAcceptance] = useState(false);
  const type = useTypography();
  // Resolve only from E09, never from the administrative study endpoint or route data.
  const participation = state.kind === 'success' ? state.studies.find(item => item.study.id === id) : undefined;
  const consentFlow = useParticipantStudyConsent(client, participation?.study.id);
  const backToStudies = () => router.replace('/');

  if (participation && (consentFlow.state.kind !== 'accepted'
    && !(consentFlow.state.kind === 'confirmed' && openedAfterAcceptance))) {
    return <StudyConsentTerm study={participation.study} state={consentFlow.state}
      onBack={backToStudies} onAccept={() => void consentFlow.accept()} onRetry={consentFlow.retry}
      onContinue={() => setOpenedAfterAcceptance(true)} />;
  }

  return <DashboardScaffold activeTab="studies">
    <Pressable accessibilityRole="button" onPress={backToStudies}
      style={styles.back}><Icon name="arrowLeft" size={16} color={colors.brand} />
      <Text style={[styles.backText, type.extraBold]}>Voltar aos meus estudos</Text></Pressable>
    {!participation ? <StudyStates state={state} onRetry={retry} missing /> : <View style={styles.card}>
      <View accessible={false} style={styles.accent} />
      <View style={styles.content}>
        <View style={styles.heading}><Text style={[styles.eyebrow, type.extraBold]}>DETALHES DO ESTUDO</Text><StudyBadge status={participation.study.status} /></View>
        <Text accessibilityRole="header" style={[styles.title, type.extraBold]}>{participation.study.title}</Text>
        <Text style={[styles.description, type.regular]}>{participation.study.objective}</Text>
        <View style={styles.metadata}>
          <View style={styles.info}><Text style={[styles.label, type.bold]}>CÓDIGO DO ESTUDO</Text><Text style={[styles.value, type.extraBold]}>{participation.study.code}</Text></View>
          <View style={styles.info}><Text style={[styles.label, type.bold]}>PESQUISADOR RESPONSÁVEL</Text><Text style={[styles.value, type.extraBold]}>{participation.study.researcher}</Text></View>
        </View>
        <View style={styles.period}><StudyDates study={participation.study} /></View>
        <StudyWithdrawalSection client={client} participation={participation} />
      </View>
    </View>}
  </DashboardScaffold>;
}

// Mounted only after the details are released, so the withdrawal query never runs behind the consent term
// and the card's last children go straight from loading to the server result.
function StudyWithdrawalSection({ client, participation }: {
  client: AuthenticatedHttpClient | null;
  participation: ParticipantStudy;
}) {
  const type = useTypography();
  const withdrawal = useParticipantWithdrawal(client, participation);
  return <>
    <Text style={[styles.description, type.regular]}>
      Participação: {withdrawalRequest(withdrawal.state)?.participationStatus ?? participation.participationStatus}
    </Text>
    <StudyWithdrawalSummary participation={participation} state={withdrawal.state} onRetry={() => void withdrawal.refresh()}
      onOpen={() => router.push(`/estudos/${encodeURIComponent(participation.study.id)}/retirada` as Href)} />
  </>;
}

function withdrawalRequest(state: ParticipantWithdrawalState) {
  return state.kind === 'success' ? state.request
    : state.kind === 'error' ? state.previous : null;
}

function StudyWithdrawalSummary({ participation, state, onRetry, onOpen }: {
  participation: ParticipantStudy;
  state: ParticipantWithdrawalState;
  onRetry: () => void;
  onOpen: () => void;
}) {
  const type = useTypography();
  const request = withdrawalRequest(state);
  if (request) return <View style={styles.withdrawalCard}>
    <Text style={[styles.withdrawalTitle, type.extraBold]}>
      Solicitação de retirada: {request.requestStatus}
    </Text>
    <Text style={[styles.withdrawalText, type.medium]}>
      Participação: {request.participationStatus}
    </Text>
    <Pressable accessibilityRole="button" onPress={onOpen} style={styles.withdrawalButton}>
      <Text style={[styles.withdrawalButtonText, type.extraBold]}>
        {request.requestStatus === 'Efetivada' ? 'Ver decisão da retirada'
          : request.requestStatus === CLOSED_BY_DIRECT_WITHDRAWAL || request.participationStatus === 'Retirado'
            ? 'Ver situação da retirada' : 'Acompanhar solicitação'}
      </Text>
    </Pressable>
  </View>;
  if (participation.participationStatus !== 'Ativo') return null;
  if (state.kind === 'loading') return <View accessibilityLabel="Consultando solicitação de retirada" style={styles.withdrawalLoading}>
    <ActivityIndicator size="small" color={colors.brand} />
    <Text style={[styles.withdrawalText, type.medium]}>Consultando solicitação de retirada…</Text>
  </View>;
  if (state.kind === 'error') return <View style={styles.withdrawalCard}>
    <Text accessibilityRole="alert" style={[styles.withdrawalError, type.medium]}>{state.message}</Text>
    <Pressable accessibilityRole="button" onPress={onRetry} style={styles.withdrawalButton}>
      <Text style={[styles.withdrawalButtonText, type.extraBold]}>Tentar novamente</Text>
    </Pressable>
  </View>;

  return <View style={styles.withdrawalCard}>
    <Pressable accessibilityRole="button" accessibilityLabel="Solicitar retirada voluntária" onPress={onOpen}
      style={styles.withdrawalButton}>
      <Text style={[styles.withdrawalButtonText, type.extraBold]}>Solicitar retirada voluntária</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 16, marginBottom: 24 },
  backText: { color: colors.brand, fontSize: 14 }, card: { borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, overflow: 'hidden', boxShadow: shadows.card },
  accent: { height: 6, backgroundColor: colors.brand }, content: { padding: 20 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  eyebrow: { color: colors.brand, fontSize: 11, letterSpacing: 1.32 }, title: { fontSize: 23, lineHeight: 32, color: colors.ink, marginTop: 20 },
  description: { fontSize: 14, lineHeight: 24, color: colors.muted, marginTop: 12 }, metadata: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 24 },
  info: { flexGrow: 1, flexBasis: '45%', minWidth: 120, borderRadius: 16, backgroundColor: colors.surface, padding: 16 },
  label: { fontSize: 10, color: colors.placeholder }, value: { fontSize: 12, lineHeight: 20, color: colors.ink, marginTop: 8 },
  period: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16, marginTop: 24 },
  withdrawalCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.alertLine, backgroundColor: colors.alertPale, padding: 16, marginTop: 20, gap: 8 },
  withdrawalTitle: { color: colors.ink, fontSize: 14 },
  withdrawalText: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  withdrawalButton: { minHeight: 44, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.alertLine },
  withdrawalButtonText: { color: colors.alertDark, fontSize: 13, textAlign: 'center' },
  withdrawalLoading: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  withdrawalError: { color: colors.alert, fontSize: 13, lineHeight: 20 },
});

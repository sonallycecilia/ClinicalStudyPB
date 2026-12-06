import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Brand } from './Brand';
import { ConsentButton } from './ConsentButton';
import { Icon } from './Icon';
import type { ParticipantStudy } from '../studies/participantStudiesApi';
import type { ParticipantStudyConsentState } from '../consent/useParticipantStudyConsent';
import { isParticipantStudyDemoEnabled } from '../demo/participantStudyDemoApi';
import { colors, layout, useTypography } from '../ui/theme';

export function StudyConsentTerm({ study, state, onBack, onAccept, onRetry, onContinue }: {
  study: ParticipantStudy['study'];
  state: ParticipantStudyConsentState;
  onBack: () => void;
  onAccept: () => void;
  onRetry: () => void;
  onContinue: () => void;
}) {
  const type = useTypography();
  const demoMode = isParticipantStudyDemoEnabled();
  const busy = state.kind === 'loading' || state.kind === 'sending';
  const consent = 'consent' in state ? state.consent : undefined;
  const acceptance = consent?.estado === 'aceito' ? consent.aceito_em : undefined;

  if (state.kind === 'loading') return <SafeAreaView style={styles.safe}>
    <View style={styles.loadingHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Voltar aos estudos" onPress={onBack} style={styles.back}>
        <Icon name="arrowLeft" size={20} color={colors.brandDark} />
      </Pressable>
      <Brand compact />
    </View>
    <View accessibilityLabel="Verificando aceite do estudo" accessibilityRole="progressbar" style={styles.loading}>
      <ActivityIndicator color={colors.brand} size="large" />
      <Text style={[styles.loadingTitle, type.extraBold]}>Verificando seu acesso</Text>
      <Text style={[styles.loadingText, type.regular]}>{demoMode
        ? 'Carregando o termo do cenário demonstrativo local.'
        : `Consultando o aceite de ${study.title} no servidor.`}</Text>
    </View>
  </SafeAreaView>;

  return <SafeAreaView style={styles.safe}>
    <View style={styles.page}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar aos estudos" disabled={busy} onPress={onBack} style={styles.back}>
          <Icon name="arrowLeft" size={20} color={colors.brandDark} />
        </Pressable>
        <View style={styles.headerContent}>
          <Brand compact />
          {consent && <Text style={[styles.headerStudy, type.bold]} numberOfLines={1}>{study.title} · Versão {consent.versao}</Text>}
        </View>
      </View>
      {demoMode && <Text style={[styles.demoNotice, type.bold]}>
        DEMONSTRAÇÃO LOCAL — esta confirmação não é enviada nem salva no servidor.
      </Text>}
      {state.kind === 'error' && <View accessibilityRole="alert" style={styles.error}>
        <Icon name="alert" color={colors.alertDark} size={18} />
        <Text style={[styles.errorText, type.bold]}>Não foi possível verificar seu aceite.</Text>
      </View>}
      {consent && <ScrollView accessibilityLabel="Texto integral do termo do estudo" style={styles.scroll} contentContainerStyle={styles.article}>
        <View style={styles.statusRow}>
          <Text style={[styles.eyebrow, type.extraBold]}>ACESSO AO ESTUDO</Text>
          <View style={[styles.statusBadge, state.kind === 'confirmed' ? styles.confirmedBadge : styles.pendingBadge]}>
            <Text style={[styles.statusText, type.extraBold]}>{state.kind === 'confirmed'
              ? demoMode ? 'Aceite simulado (local)' : 'Aceite confirmado'
              : 'Aceite pendente'}</Text>
          </View>
        </View>
        <View style={styles.termHeader}>
          <Text accessibilityRole="header" style={[styles.title, type.extraBold]}>TERMO SIMULADO DE PARTICIPAÇÃO NO ESTUDO</Text>
          <Text style={[styles.institution, type.bold]}>ClinicalStudyPB — Sistema de Gestão de Estudos Clínicos</Text>
          <View style={styles.studyCard}>
            <Text style={[styles.studyCaption, type.medium]}>Estudo vinculado à sua conta</Text>
            <Text style={[styles.studyTitle, type.extraBold]}>{study.title}</Text>
            <Text style={[styles.metadata, type.medium]}>Código do estudo: {study.code}</Text>
            <Text style={[styles.metadata, type.medium]}>Versão {consent.versao}</Text>
            {!!study.objective.trim() && <Text style={[styles.objective, type.regular]}><Text style={type.bold}>Objetivo do estudo: </Text>{study.objective}</Text>}
          </View>
        </View>
        <View style={styles.sections}>
          {splitSections(consent.texto).map((section, index) => <View key={`${section.title}-${index}`} style={styles.section}>
            {section.title && <Text accessibilityRole="header" style={[styles.sectionTitle, type.extraBold]}>{section.title}</Text>}
            <Text style={[styles.body, type.regular]}>{section.body}</Text>
          </View>)}
        </View>
      </ScrollView>}
      {!consent && state.kind === 'error' && <View style={styles.errorBody}>
        <Text style={[styles.errorDescription, type.regular]}>O estudo permanece bloqueado até que o servidor confirme o estado do aceite.</Text>
      </View>}
      <View style={styles.footer}>
        {state.kind === 'pending' && <>
          <Text style={[styles.footerHint, type.regular]}>{demoMode
            ? 'A confirmação será simulada apenas nesta sessão local.'
            : 'O conteúdo do estudo será liberado após a confirmação do servidor.'}</Text>
          <ConsentButton disabled={busy} onPress={onAccept}>Li e aceito</ConsentButton>
          <Pressable accessibilityRole="button" disabled={busy} onPress={onBack} style={styles.secondary}>
            <Text style={[styles.secondaryText, type.bold]}>Agora não</Text>
          </Pressable>
        </>}
        {state.kind === 'sending' && <>
          <View accessibilityLiveRegion="polite" style={styles.sending}>
            <ActivityIndicator color={colors.brand} size="small" />
            <Text style={[styles.sendingText, type.semibold]}>Registrando aceite…</Text>
          </View>
          <ConsentButton disabled onPress={onAccept}>Li e aceito</ConsentButton>
        </>}
        {state.kind === 'error' && <>
          <ConsentButton disabled={false} onPress={onRetry}>Tentar novamente</ConsentButton>
          <Pressable accessibilityRole="button" onPress={onBack} style={styles.secondary}>
            <Text style={[styles.secondaryText, type.bold]}>Agora não</Text>
          </Pressable>
        </>}
        {state.kind === 'confirmed' && <>
          <View accessibilityLiveRegion="polite" style={styles.confirmation}>
            <Icon name="check" size={18} color={colors.successDark} />
            <View style={styles.confirmationContent}>
              <Text style={[styles.confirmationTitle, type.bold]}>{demoMode ? 'Aceite simulado nesta sessão' : 'Aceite confirmado'}</Text>
              {!!acceptance && <Text style={[styles.confirmationDetail, type.medium]}>Versão {consent?.versao} · {new Date(acceptance).toLocaleString('pt-BR')}</Text>}
            </View>
          </View>
          <ConsentButton disabled={false} onPress={onContinue}>Acessar estudo</ConsentButton>
        </>}
      </View>
    </View>
  </SafeAreaView>;
}

function splitSections(text: string) {
  const parts = text.trim().split(/(?=^[1-5]\.\s)/m).filter(Boolean);
  return parts.map(part => {
    const [first, ...rest] = part.split(/\r?\n/);
    if (/^[1-5]\.\s/.test(first.trim())) return { title: first.trim(), body: rest.join('\n').trim() };
    return { title: '', body: part.trim() };
  });
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white, alignItems: 'center' },
  page: { flex: 1, width: '100%', maxWidth: layout.maxWidth },
  loadingHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 14 },
  loadingTitle: { fontSize: 20, color: colors.ink, textAlign: 'center' },
  loadingText: { fontSize: 14, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line },
  back: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  headerContent: { flex: 1, minWidth: 0 }, headerStudy: { marginTop: 6, color: colors.muted, fontSize: 11 },
  demoNotice: { paddingHorizontal: 20, paddingVertical: 10, backgroundColor: colors.preparation, color: colors.brandDark, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  scroll: { flex: 1, backgroundColor: colors.surface }, article: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 36 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 18 },
  eyebrow: { color: colors.brandDark, fontSize: 11, letterSpacing: 1.4 },
  statusBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  pendingBadge: { backgroundColor: colors.preparation }, confirmedBadge: { backgroundColor: colors.successSoft },
  statusText: { color: colors.brandDark, fontSize: 11 },
  termHeader: { borderBottomWidth: 1, borderColor: colors.line, paddingBottom: 24 },
  title: { color: colors.ink, fontSize: 20, lineHeight: 28, letterSpacing: -0.5 },
  institution: { color: colors.brandDark, fontSize: 14, lineHeight: 24, marginTop: 10 },
  studyCard: { marginTop: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, padding: 16 },
  studyCaption: { color: colors.muted, fontSize: 12 }, studyTitle: { color: colors.ink, fontSize: 15, lineHeight: 22, marginTop: 4 },
  metadata: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  objective: { color: colors.ink, fontSize: 13, lineHeight: 21, marginTop: 12 },
  sections: { }, section: { borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 22 },
  sectionTitle: { color: colors.ink, fontSize: 16, lineHeight: 24, marginBottom: 10 },
  body: { color: colors.ink, fontSize: 14, lineHeight: 24 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, margin: 16, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.alertLine, backgroundColor: colors.alertPale },
  errorText: { flex: 1, color: colors.alertDark, fontSize: 13, lineHeight: 20 },
  errorBody: { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  errorDescription: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  footer: { flexShrink: 0, gap: 10, borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, backgroundColor: colors.white },
  footerHint: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginBottom: 2 },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  secondaryText: { color: colors.brandDark, fontSize: 14 },
  sending: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 4 },
  sendingText: { color: colors.muted, fontSize: 13 },
  confirmation: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 12, backgroundColor: colors.successSoft, padding: 12 },
  confirmationContent: { flex: 1 }, confirmationTitle: { color: colors.successDark, fontSize: 14 },
  confirmationDetail: { color: colors.successDark, fontSize: 11, marginTop: 4 },
});

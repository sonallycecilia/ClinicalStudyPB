import { useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DashboardScaffold } from '../components/DashboardScaffold';
import { Icon } from '../components/Icon';
import { PendingRescheduleRequestCard } from '../components/PendingRescheduleRequestCard';
import { VisitDatePicker } from '../components/VisitDatePicker';
import { VisitStates } from '../components/VisitStates';
import { colors, shadows, useTypography } from '../ui/theme';
import { nextLocalDateKey } from '../visits/dateOnly';
import { rescheduleErrorDetails, validateRescheduleRequestForm, type RescheduleFormErrors, type StoredRescheduleRequest } from '../visits/participantRescheduleApi';
import { useRescheduleRequests } from '../visits/RescheduleRequestsContext';
import { useVisits } from '../visits/VisitsContext';
import { visitDateLabels } from '../visits/participantVisitsApi';
import { visitsPath, visitPath } from '../visits/paths';

export default function VisitActionScreen() {
  const { id, action } = useLocalSearchParams<{ id: string; action: string }>();
  const { state, confirmAttendance } = useVisits();
  const { requestsByVisitId, requestReschedule } = useRescheduleRequests();
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState<RescheduleFormErrors>({});
  const [submissionError, setSubmissionError] = useState('');
  const [successfulRequest, setSuccessfulRequest] = useState<StoredRescheduleRequest | null>(null);
  const [focused, setFocused] = useState(false);
  const [today] = useState(() => new Date());
  const [submission, setSubmission] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const submitting = useRef(false);
  const type = useTypography();
  const visit = state.kind === 'success' ? state.visits.find(item => item.id === id) : undefined;
  const pendingRequest = visit ? requestsByVisitId[visit.id] : undefined;
  const displayedRequest = pendingRequest ?? successfulRequest;
  const pendingDisplayedRequest = displayedRequest?.response.requestStatus === 'Pendente' ? displayedRequest : undefined;
  const isReschedule = action === 'reagendar';
  const valid = visit?.status === 'Agendada'
    && (isReschedule || action === 'confirmar');
  const isConfirm = action === 'confirmar';
  const sending = submission === 'sending';
  const originalDate = visit ? new Date(visit.scheduledAt) : null;
  const minimumDate = nextLocalDateKey(today);
  const currentValidation = visit && isReschedule
    ? validateRescheduleRequestForm({ reason, suggestedDate: date, scheduledAt: visit.scheduledAt, today })
    : {};
  const fieldErrors = { ...currentValidation, ...serverFieldErrors };
  const formValid = Object.keys(fieldErrors).length === 0;

  async function submitConfirmation() {
    if (!visit || submitting.current || submission === 'success') return;
    submitting.current = true;
    setSubmission('sending');
    try {
      await confirmAttendance(visit.id);
      setSubmission('success');
    } catch {
      setSubmission('error');
    } finally {
      submitting.current = false;
    }
  }
  async function submitReschedule() {
    if (!visit || submitting.current || sending || pendingDisplayedRequest) return;
    const errors = validateRescheduleRequestForm({ reason, suggestedDate: date, scheduledAt: visit.scheduledAt, today: new Date() });
    if (Object.keys(errors).length) {
      setServerFieldErrors(errors);
      return;
    }
    setServerFieldErrors({});

    submitting.current = true;
    setSubmission('sending');
    setSubmissionError('');
    try {
      const request = await requestReschedule({
        scheduledVisitId: visit.id,
        reason: reason.trim(),
        suggestedDate: date,
      });
      setSuccessfulRequest(request);
      setSubmission('success');
    } catch (error) {
      const details = rescheduleErrorDetails(error);
      if (details.field) setServerFieldErrors({ [details.field]: details.message });
      setSubmissionError(details.field ? '' : details.message);
      setSubmission('error');
    } finally {
      submitting.current = false;
    }
  }
  function updateReason(value: string) {
    setReason(value);
    setServerFieldErrors(previous => {
      const { reason: _reason, ...remaining } = previous;
      return remaining;
    });
    setSubmissionError('');
    if (submission === 'error') setSubmission('idle');
  }
  function updateDate(value: string) {
    setDate(value);
    setServerFieldErrors(previous => {
      const { suggestedDate: _suggestedDate, ...remaining } = previous;
      return remaining;
    });
    setSubmissionError('');
    if (submission === 'error') setSubmission('idle');
  }
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace(visit ? visitPath(visit.id) : visitsPath);
  };
  const labels = visit && visitDateLabels(visit.scheduledAt);
  return <DashboardScaffold activeTab="visits">
    <Pressable accessibilityRole="button" accessibilityLabel="Voltar aos detalhes" onPress={back} style={styles.back}><Icon name="arrowLeft" size={16} color={colors.brand} /><Text style={[styles.backText, type.extraBold]}>Voltar</Text></Pressable>
    {!visit || !labels || !valid ? <VisitStates missing /> : <>
      <View style={styles.card}>
        <Text style={[styles.eyebrow, type.extraBold]}>{isReschedule ? 'SOLICITAR REAGENDAMENTO' : 'CONFIRMAR PRESENÇA'}</Text>
        <Text accessibilityRole="header" style={[styles.name, type.extraBold]}>{visit.plannedVisitName}</Text>
        <Text style={[styles.study, type.bold]}>{visit.studyTitle}</Text>
        <View style={styles.info}>
          <View style={styles.row}><Icon name="calendar" size={16} color={colors.brand} /><Text style={[styles.text, type.regular]}>{labels.date} · {labels.day}</Text></View>
          <View style={styles.row}><Icon name="clock" size={16} color={colors.brand} /><Text style={[styles.text, type.regular]}>{labels.time}</Text></View>
          <View style={styles.row}><Icon name="location" size={16} color={colors.brand} /><Text style={[styles.text, type.regular]}>{visit.location ?? 'Local a informar'}</Text></View>
        </View>
      </View>
      <Text style={[styles.explanation, type.regular]}>{isReschedule ? 'A equipe avaliará a solicitação. A visita atual permanece válida até a confirmação de uma nova data.' : 'A confirmação indica sua intenção de comparecer a esta visita.'}</Text>
      {isReschedule && displayedRequest && <PendingRescheduleRequestCard request={displayedRequest} />}
      {isReschedule && !pendingDisplayedRequest
        && (!displayedRequest || displayedRequest.response.requestStatus === 'Recusada') && <View style={styles.fields}>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, type.bold]}>Nova data sugerida</Text>
          <VisitDatePicker value={date} onChange={updateDate} minimumDate={minimumDate}
            excludedDates={originalDate ? [`${originalDate.getFullYear()}-${String(originalDate.getMonth() + 1).padStart(2, '0')}-${String(originalDate.getDate()).padStart(2, '0')}`] : []} />
          {!!fieldErrors.suggestedDate && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.fieldError, type.medium]}>{fieldErrors.suggestedDate}</Text>}
        </View>
        <View style={styles.fieldGroup}><Text style={[styles.label, type.bold]}>Motivo</Text>
          <TextInput accessibilityLabel="Motivo" value={reason} onChangeText={updateReason} multiline numberOfLines={4} textAlignVertical="top"
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[styles.reason, type.regular, focused && { borderColor: colors.brand }]} />
          {!!fieldErrors.reason && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.fieldError, type.medium]}>{fieldErrors.reason}</Text>}
        </View>
      </View>}
      {isConfirm ? <>
        {sending && <View accessibilityLiveRegion="polite" accessibilityRole="progressbar" style={styles.sending}>
          <Text style={[styles.sendingText, type.extraBold]}>Confirmando...</Text>
        </View>}
        {(submission === 'success' || visit.attendanceConfirmed) && <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.confirmation}>
          <Icon name="check" size={18} color={colors.success} />
          <Text style={[styles.confirmationText, type.extraBold]}>Presença confirmada</Text>
        </View>}
        {submission === 'error' && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.error, type.bold]}>
          Não foi possível confirmar sua presença. Tente novamente.
        </Text>}
        {submission !== 'success' && !visit.attendanceConfirmed && <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: sending, busy: sending }}
          disabled={sending}
          onPress={() => void submitConfirmation()}
          style={({ pressed }) => [styles.submit, pressed && !sending && { opacity: 0.8 }, sending && styles.disabled]}>
          <Text style={[styles.submitText, type.extraBold]}>{sending ? 'Confirmando...' : 'Confirmar presença'}</Text>
        </Pressable>}
      </> : pendingDisplayedRequest ? <>
        {submission === 'success' && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.success, type.bold]}>Solicitação enviada.</Text>}
      </> : displayedRequest?.response.requestStatus === 'Aceita' ? <></> : <>
        {sending && <View accessibilityLiveRegion="polite" accessibilityRole="progressbar" style={styles.sending}>
          <Text style={[styles.sendingText, type.extraBold]}>Enviando solicitação...</Text>
        </View>}
        {!!submissionError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.error, type.bold]}>{submissionError}</Text>}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: sending || !formValid, busy: sending }}
          disabled={sending || !formValid} onPress={() => void submitReschedule()}
          style={({ pressed }) => [styles.submit, (sending || !formValid) && styles.disabled, pressed && !sending && formValid && { opacity: 0.8 }]}>
          <Text style={[styles.submitText, type.extraBold]}>{sending ? 'Enviando...' : 'Enviar solicitação'}</Text>
        </Pressable>
      </>}
      <Pressable accessibilityRole="button" onPress={back} style={styles.cancel}><Text style={[styles.text, type.bold]}>Voltar</Text></Pressable>
    </>}
  </DashboardScaffold>;
}
const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 16, marginBottom: 20 }, backText: { fontSize: 14, color: colors.brand },
  card: { borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, padding: 20, boxShadow: shadows.card },
  eyebrow: { fontSize: 11, color: colors.brand, letterSpacing: 1.32 }, name: { marginTop: 8, fontSize: 20, lineHeight: 28, color: colors.ink }, study: { marginTop: 4, fontSize: 12, lineHeight: 20, color: colors.muted },
  info: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderColor: colors.line, gap: 8 }, row: { flexDirection: 'row', gap: 8 }, text: { fontSize: 14, color: colors.muted, flexShrink: 1, lineHeight: 20 },
  explanation: { marginTop: 20, fontSize: 14, lineHeight: 24, color: colors.muted }, fields: { marginTop: 20, gap: 16 }, fieldGroup: { gap: 8 }, label: { fontSize: 14, color: colors.ink },
  fieldError: { color: colors.alertDark, fontSize: 12, lineHeight: 18 },
  reason: { minHeight: 112, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white, padding: 12, color: colors.ink, fontSize: 14 },
  submit: { minHeight: 56, marginTop: 20, borderRadius: 16, backgroundColor: colors.brand, paddingHorizontal: 20, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', boxShadow: shadows.button }, submitText: { fontSize: 14, color: colors.white },
  cancel: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  sending: { marginTop: 20, minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.brandPale },
  sendingText: { fontSize: 14, color: colors.brand },
  confirmation: { marginTop: 20, minHeight: 56, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: colors.successSoft, paddingHorizontal: 20 },
  confirmationText: { fontSize: 14, color: colors.success },
  success: { marginTop: 16, color: colors.success, textAlign: 'center', fontSize: 14 },
  error: { marginTop: 16, borderRadius: 12, backgroundColor: colors.alertPale, color: colors.alertDark, padding: 12, fontSize: 12, lineHeight: 20, textAlign: 'center' },
  disabled: { opacity: 0.6 },
});

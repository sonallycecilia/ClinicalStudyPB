import { StyleSheet, Text, View } from 'react-native';
import { colors, useTypography } from '../ui/theme';
import { dateKeyLabel } from '../visits/dateOnly';
import type { StoredRescheduleRequest } from '../visits/participantRescheduleApi';

export function PendingRescheduleRequestCard({ request }: { request: StoredRescheduleRequest }) {
  const type = useTypography();
  return <View accessibilityLiveRegion="polite" style={styles.card}>
    <Text style={[styles.title, type.extraBold]}>Pedido de reagendamento pendente</Text>
    {request.simulated && <Text style={[styles.demo, type.bold]}>Simulação local — não enviado ao Backend</Text>}
    <Text style={[styles.item, type.regular]}>Protocolo{request.simulated ? ' simulado' : ''}: {request.response.requestId}</Text>
    <Text style={[styles.item, type.regular]}>Data vigente: {dateKeyLabel(request.response.scheduledDate)}</Text>
    <Text style={[styles.item, type.regular]}>Data sugerida: {dateKeyLabel(request.response.suggestedDate)}</Text>
    <Text style={[styles.item, type.regular]}>Motivo: {request.input.reason}</Text>
    <Text style={[styles.note, type.medium]}>A visita original continua agendada até a decisão da equipe.</Text>
  </View>;
}

const styles = StyleSheet.create({
  card: { marginTop: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.brandSoft, backgroundColor: colors.brandPale, gap: 8 },
  title: { color: colors.brandDark, fontSize: 15, lineHeight: 22 },
  demo: { color: colors.preparationDark, fontSize: 12, lineHeight: 18 },
  item: { color: colors.ink, fontSize: 13, lineHeight: 20 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 2 },
});

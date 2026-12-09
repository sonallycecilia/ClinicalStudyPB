import { StyleSheet, Text, View } from 'react-native';
import { colors, useTypography } from '../ui/theme';
import { dateKeyLabel } from '../visits/dateOnly';
import type { StoredRescheduleRequest } from '../visits/participantRescheduleApi';

export function PendingRescheduleRequestCard({ request }: { request: StoredRescheduleRequest }) {
  const type = useTypography();
  const status = request.response.requestStatus;
  const title = status === 'Pendente'
    ? 'Pedido de reagendamento pendente'
    : status === 'Aceita'
      ? 'Reagendamento aprovado'
      : status === 'Recusada'
        ? 'Reagendamento recusado'
        : 'Pedido de reagendamento';
  return <View accessibilityLiveRegion="polite" style={styles.card}>
    <Text style={[styles.title, type.extraBold]}>{title}</Text>
    <Text style={[styles.item, type.regular]}>Protocolo: {request.response.requestId}</Text>
    <Text style={[styles.item, type.regular]}>Data vigente: {dateKeyLabel(request.response.scheduledDate)}</Text>
    <Text style={[styles.item, type.regular]}>Data sugerida: {dateKeyLabel(request.response.suggestedDate)}</Text>
    {!!request.input.reason && <Text style={[styles.item, type.regular]}>Motivo: {request.input.reason}</Text>}
    <Text style={[styles.note, type.medium]}>
      {status === 'Pendente'
        ? 'A visita original continua agendada até a decisão da equipe.'
        : status === 'Aceita'
          ? 'A nova data foi aplicada. Confirme sua presença novamente.'
          : 'A data original foi preservada.'}
    </Text>
  </View>;
}

const styles = StyleSheet.create({
  card: { marginTop: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.brandSoft, backgroundColor: colors.brandPale, gap: 8 },
  title: { color: colors.brandDark, fontSize: 15, lineHeight: 22 },
  demo: { color: colors.preparationDark, fontSize: 12, lineHeight: 18 },
  item: { color: colors.ink, fontSize: 13, lineHeight: 20 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 2 },
});

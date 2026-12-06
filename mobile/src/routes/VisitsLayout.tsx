import { Stack } from 'expo-router';
import { RescheduleRequestsProvider } from '../visits/RescheduleRequestsContext';
import { VisitsProvider } from '../visits/VisitsContext';

export function VisitsLayout() {
  return <VisitsProvider><RescheduleRequestsProvider><Stack screenOptions={{ headerShown: false }} /></RescheduleRequestsProvider></VisitsProvider>;
}
export default VisitsLayout;

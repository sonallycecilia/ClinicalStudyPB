import { router, useLocalSearchParams } from 'expo-router';
import { DashboardScaffold } from '../../../components/DashboardScaffold';
import { StudyStates } from '../../../components/StudyStates';
import WithdrawalRequestScreen from '../../../screens/WithdrawalRequestScreen';
import { useParticipantStudies } from '../../../studies/useParticipantStudies';

export default function StudyWithdrawalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, retry } = useParticipantStudies();
  const participation = state.kind === 'success'
    ? state.studies.find(item => item.study.id === id)
    : undefined;

  if (state.kind !== 'success') {
    return <DashboardScaffold activeTab="studies"><StudyStates state={state} onRetry={retry} /></DashboardScaffold>;
  }
  if (!participation) {
    return <DashboardScaffold activeTab="studies">
      <StudyStates state={state} onRetry={retry} missing />
    </DashboardScaffold>;
  }

  return <WithdrawalRequestScreen participation={participation} onBack={() => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/estudos/[id]', params: { id: participation.study.id } });
  }} />;
}

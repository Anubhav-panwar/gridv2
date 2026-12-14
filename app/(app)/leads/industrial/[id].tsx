import { useLocalSearchParams } from 'expo-router';
import { LeadDetailView } from '../../../../src/components/v101/LeadDetailView';

export default function IndustrialLeadDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LeadDetailView id={id} />;
}

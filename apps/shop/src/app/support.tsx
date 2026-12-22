import { SupportScreen } from '@mashaweer/mobile';
import { router, useLocalSearchParams } from 'expo-router';

export default function Support() {
  const { order, label } = useLocalSearchParams<{ order?: string; label?: string }>();
  return <SupportScreen onBack={() => router.back()} orderId={order} orderLabel={label} />;
}

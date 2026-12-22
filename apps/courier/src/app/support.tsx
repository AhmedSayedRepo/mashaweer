import { SupportScreen } from '@mashaweer/mobile';
import { router } from 'expo-router';

export default function Support() {
  return <SupportScreen onBack={() => router.back()} />;
}

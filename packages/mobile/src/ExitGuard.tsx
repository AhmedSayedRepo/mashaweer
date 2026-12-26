import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { BackHandler, Platform, ToastAndroid } from 'react-native';
import { onBackPress } from './exit-guard';
import { tr } from '@mashaweer/shared';

/** Android's back button leaves the app only when pressed twice. Rendered next to the root Stack. */
export function ExitGuard() {
  const router = useRouter();
  const hintAt = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const now = Date.now();
      const what = onBackPress(router.canGoBack(), hintAt.current, now);
      if (what !== 'hint') return false;
      hintAt.current = now;
      ToastAndroid.show(tr('دوس رجوع تاني عشان تقفل'), ToastAndroid.SHORT);
      return true;
    });
    return () => sub.remove();
  }, [router]);
  return null;
}

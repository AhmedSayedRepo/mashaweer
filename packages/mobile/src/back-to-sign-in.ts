import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';
import { signOutHere } from './auth';

/**
 * The way back from a sign-up form. There is no page before it: going back is signing out, and the
 * root layout then shows the sign-in page. Android's back button does the same while the form is open.
 */
export function useBackToSignIn(busy: boolean): () => void {
  const leave = useCallback(() => {
    if (!busy) void signOutHere();
  }, [busy]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        leave();
        return true;
      });
      return () => sub.remove();
    }, [leave]),
  );
  return leave;
}

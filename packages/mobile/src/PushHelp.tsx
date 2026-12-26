import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { type PushState, registerForPush } from './push';
import { Body, Button, Panel } from './ui';
import { tr } from '@mashaweer/shared';

const HIDDEN_KEY = 'mashaweer-push-help-hidden';
let state: PushState | null = null;
const listeners = new Set<() => void>();
function setState(next: PushState) {
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Null until it is known. */
export function usePushState() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => null,
  );
}

/** Registers this phone for notifications once `ready`. `why`: what the person gets from them, in the question. */
export function usePush(ready: boolean, why: string) {
  useEffect(() => {
    if (!ready) return;
    void registerForPush({ why }).then(setState);
    // Back from the phone's settings with notifications on.
    const sub = AppState.addEventListener('change', async (s) => {
      if (s !== 'active' || state !== 'off') return;
      const now = await Notifications.getPermissionsAsync().catch(() => null);
      if (now?.granted) setState(await registerForPush({ why }));
    });
    return () => sub.remove();
  }, [ready, why]);
}

/** Shown while notifications are off on a phone that could have them. `canHide`: the app is still useful without. */
export function PushHelp({ why, canHide }: { why: string; canHide?: boolean }) {
  const push = usePushState();
  const [hidden, setHidden] = useState(!!canHide);
  useEffect(() => {
    if (canHide) AsyncStorage.getItem(HIDDEN_KEY).then((v) => setHidden(!!v), () => {});
  }, [canHide]);
  if (push !== 'off' || hidden) return null;
  return (
    <Panel title={tr('الإشعارات مقفولة')}>
      <Body muted>{why}</Body>
      <Button testID="allow-push" variant="secondary" icon="bell-outline" title={tr('شغّل الإشعارات')} onPress={() => void registerForPush({ why, pressed: true }).then(setState)} />
      {canHide ? (
        <Button
          testID="hide-push-help"
          variant="quiet"
          title={tr('مش محتاجها')}
          onPress={() => {
            setHidden(true);
            AsyncStorage.setItem(HIDDEN_KEY, '1').catch(() => {});
          }}
        />
      ) : null}
    </Panel>
  );
}

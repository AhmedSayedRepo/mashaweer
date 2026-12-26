import { useHoldUpdate } from '@mashaweer/mobile';
import { formatEgp, pickAlert, tr } from '@mashaweer/shared';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { orderAlert } from '../../modules/order-alert';
import type { BoardOrder } from './board';
import { isStalePush, useStaleNotices } from './stale';

let ringsItself = false;

// With the alert on the screen ringing, the same order's ordinary banner and sound would be in its way.
// Imported after @mashaweer/mobile, so this takes the place of the handler set there.
if (orderAlert) {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      // An order given by the admin, arriving after it was picked up, is shown nowhere.
      const stale = isStalePush(n.request.content.data);
      const quiet = stale || (ringsItself && n.request.content.data?.status === 'requested');
      return { shouldPlaySound: !quiet, shouldSetBadge: false, shouldShowBanner: !quiet, shouldShowList: !stale };
    },
  });
}

/**
 * Which order covers the screen: one that just appeared on the board, or the one whose notification
 * opened the app. `enabled`: the courier can take another order now.
 */
export function useOrderAlert(board: BoardOrder[] | null, reload: () => Promise<unknown>, enabled: boolean) {
  const [alert, setAlert] = useState<{ id: string; checked: boolean } | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const handled = useRef(new Set<string>());
  const showing = useRef(false);
  useHoldUpdate(!!alert);
  useStaleNotices(board);

  useEffect(() => {
    ringsItself = enabled;
    orderAlert?.setEnabled(enabled);
  }, [enabled]);

  useEffect(() => {
    showing.current = !!alert;
  }, [alert]);

  // A push about a new order, with the app open: the board on hand is older than it.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationReceivedListener((n) => {
      if (n.request.content.data?.status === 'requested') void reload();
    });
    return () => sub.remove();
  }, [reload]);

  const open = useCallback(
    (id: string) => {
      if (handled.current.has(id)) {
        // Answered already, and no alert is up: the rest of the app stays behind the lock.
        if (!showing.current) void orderAlert?.hideOverLockScreen();
        return;
      }
      handled.current.add(id);
      setAlert({ id, checked: false });
      // The board on hand may be older than the order.
      reload().finally(() => setAlert((a) => (a?.id === id ? { id, checked: true } : a)));
    },
    [reload],
  );

  useEffect(() => {
    if (!orderAlert) return;
    const take = () => {
      const id = orderAlert?.takePending();
      if (id) open(id);
    };
    take();
    const tapped = orderAlert.addListener('onAlert', (e) => {
      orderAlert?.takePending();
      open(e.orderId);
    });
    const back = AppState.addEventListener('change', (s) => s === 'active' && take());
    return () => {
      tapped.remove();
      back.remove();
    };
  }, [open]);

  useEffect(() => {
    if (!board || Platform.OS === 'web') return;
    const next = pickAlert(seen.current, board);
    seen.current = new Set([...(seen.current ?? []), ...board.map((o) => o.id)]);
    if (!next || !enabled || handled.current.has(next)) return;
    handled.current.add(next);
    setAlert((a) => a ?? { id: next, checked: true });
    const order = board.find((o) => o.id === next);
    // Found while nobody is looking: ring from the notification, as a push would.
    if (order && AppState.currentState !== 'active') {
      orderAlert?.show(next, tr('أوردر جديد · {0}', formatEgp(order.delivery_fee_egp)), tr('من {0}', order.shop_name));
    }
  }, [board, enabled]);

  const close = useCallback(() => {
    setAlert((a) => {
      if (a) orderAlert?.dismiss(a.id);
      return null;
    });
    orderAlert?.stopRinging();
  }, []);

  return { alert, close };
}

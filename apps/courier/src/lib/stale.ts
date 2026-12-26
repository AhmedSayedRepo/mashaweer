import { type Assignment, type OrderPushData, asksForPickup, assignmentKey, finishedPickups, isStaleAssignment } from '@mashaweer/shared';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { orderAlert } from '../../modules/order-alert';
import type { BoardOrder } from './board';

/** Pickups behind this courier since the app started. The phone's own side keeps them longer. */
const done = new Set<string>();

/** For a push that arrives while the app is open: the phone's side only covers new APKs. */
export const isStalePush = (data: unknown) => isStaleAssignment(data as OrderPushData | undefined, done);

async function clearShade(finished: Assignment) {
  const shown = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(
    shown
      .filter((n) => asksForPickup(n.request.content.data as OrderPushData, finished))
      .map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
  );
}

/**
 * Once an order is picked up, or is no longer this courier's, a notification asking to go and get it
 * is taken down, and one that arrives late is not shown.
 */
export function useStaleNotices(board: BoardOrder[] | null) {
  const before = useRef<BoardOrder[] | null>(null);

  useEffect(() => {
    if (!board || Platform.OS === 'web') return;
    const finished = finishedPickups(before.current, board);
    before.current = board;
    for (const pickup of finished) {
      done.add(assignmentKey(pickup));
      // Missing in an APK built before it.
      orderAlert?.pickupDone?.(pickup.id, pickup.accepted);
      clearShade(pickup).catch(() => {});
    }
  }, [board]);
}

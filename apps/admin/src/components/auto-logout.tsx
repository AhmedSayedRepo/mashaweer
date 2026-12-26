'use client';

import { AUTO_LOGOUT_MIN_IDLE, idleTooLong, type AutoLogout as Setting } from '@mashaweer/shared';
import { useEffect, useRef } from 'react';
import { signOutIdle } from '@/app/actions';
import { hidePage, readTouch, writeTouch } from '@/lib/last-touch';

const TOUCHES = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll'] as const;

/**
 * Signs this browser out after it was left alone for the time in the settings. The last touch is kept
 * in the browser, so every open tab counts as one, and a browser shut overnight is asked in the morning.
 * This does it on an open page; the proxy asks the same before it gives out anything.
 */
export function AutoLogout({ setting, userId, signedInAt }: { setting: Setting | null; userId: string; signedInAt: number }) {
  const now = useRef(setting);
  useEffect(() => {
    now.current = setting;
  }, [setting]);

  useEffect(() => {
    let written = 0;
    let leaving = false;
    const keep = () => {
      written = Date.now();
      writeTouch(userId, written);
    };
    // True once it has decided to sign out.
    const look = () => {
      const s = now.current;
      if (!s?.admin || leaving) return leaving;
      const last = Math.max(readTouch(userId) || Date.now(), signedInAt);
      if (Date.now() - last < AUTO_LOGOUT_MIN_IDLE * 60_000 || !idleTooLong(s, last, Date.now())) return false;
      leaving = true;
      hidePage(true);
      // Not signed out (no network): the page stays hidden, and the next look tries again.
      signOutIdle().catch(() => {
        leaving = false;
      });
      return true;
    };
    const touch = () => {
      if (Date.now() - written < 15_000) return;
      // The first touch after a long time away must not undo it.
      if (!look()) keep();
    };
    // Opening the dashboard is using it.
    if (!look()) keep();
    const seen = () => {
      if (document.visibilityState === 'visible') touch();
    };
    const timer = setInterval(look, 60_000);
    for (const e of TOUCHES) window.addEventListener(e, touch, { capture: true, passive: true });
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      for (const e of TOUCHES) window.removeEventListener(e, touch, { capture: true });
      document.removeEventListener('visibilitychange', seen);
      hidePage(false);
    };
  }, [userId, signedInAt]);

  return null;
}

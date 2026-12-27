import { getSupabase } from '@mashaweer/mobile';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { loadNetwork, type Network } from './data';
import { useLive } from './live';

type NetworkState = {
  net: Network | null;
  error: boolean;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  refreshing: boolean;
};

const Ctx = createContext<NetworkState>({
  net: null,
  error: false,
  reload: async () => {},
  refresh: async () => {},
  refreshing: false,
});

/** Which sign-in codes are waiting, to notice a new one. */
const codesKey = (codes: { phone: string; created_at: string }[]) => codes.map((c) => `${c.phone}@${c.created_at}`).join();

/**
 * Shops, couriers, payments and the latest orders, loaded once for every tab and kept live: orders and
 * fee screenshots as they change, the rest once a minute. Someone who waits for a sign-in code is asked
 * about on its own, which costs little.
 */
export function NetworkProvider({ children }: { children: ReactNode }) {
  const { data, error, reload, refresh, refreshing } = useLive(loadNetwork, {
    tables: ['orders', 'fee_transfers'],
    channel: 'admin-network',
    pollMs: 60000,
    // Each load is large: a busy minute is six of them at most.
    gapMs: 10000,
  });
  const codes = useRef<string | null>(null);
  useEffect(() => {
    codes.current = data ? codesKey(data.logins) : null;
  }, [data]);
  useEffect(() => {
    const timer = setInterval(async () => {
      if (AppState.currentState !== 'active' || codes.current === null) return;
      const { data: waiting, error: failed } = await getSupabase().rpc('admin_login_codes');
      if (!failed && codes.current !== null && codesKey(waiting ?? []) !== codes.current) await reload();
    }, 15000);
    return () => clearInterval(timer);
  }, [reload]);
  return <Ctx.Provider value={{ net: data, error, reload, refresh, refreshing }}>{children}</Ctx.Provider>;
}

export function useNetwork() {
  return useContext(Ctx);
}

/** Lets a screen render from fixed data (the screenshot gallery) instead of the live network. */
export function NetworkFixture({ value, children }: { value: Network; children: ReactNode }) {
  return (
    <Ctx.Provider
      value={{ net: value, error: false, reload: async () => {}, refresh: async () => {}, refreshing: false }}
    >
      {children}
    </Ctx.Provider>
  );
}

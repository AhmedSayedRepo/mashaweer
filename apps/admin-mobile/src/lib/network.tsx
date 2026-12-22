import { createContext, useContext, type ReactNode } from 'react';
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

/** Shops, couriers, payments and the latest orders, loaded once for every tab and kept live. */
export function NetworkProvider({ children }: { children: ReactNode }) {
  const { data, error, reload, refresh, refreshing } = useLive(loadNetwork, {
    tables: ['orders', 'shops', 'couriers', 'subscriptions', 'courier_day_passes'],
    channel: 'admin-network',
    pollMs: 10000,
  });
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

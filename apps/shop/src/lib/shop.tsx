import { useMyProfile } from '@mashaweer/mobile';
import { createContext, useContext, type ReactNode } from 'react';
import { useMyShop } from '../useMyShop';

type ShopState = ReturnType<typeof useMyShop> & { profile: ReturnType<typeof useMyProfile> };

const ShopContext = createContext<ShopState | null>(null);

/** Loads the signed-in shop once for every tab. */
export function ShopProvider({ children }: { children: ReactNode }) {
  const profile = useMyProfile();
  const shop = useMyShop();
  return <ShopContext.Provider value={{ ...shop, profile }}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopState {
  const v = useContext(ShopContext);
  if (!v) throw new Error('useShop outside ShopProvider');
  return v;
}

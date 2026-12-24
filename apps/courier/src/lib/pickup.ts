/** The order being accepted on this phone: its map opens on the whole screen, once, so the courier can head to the shop. */
let pending: string | null = null;

export const openPickupMap = (id: string | null) => {
  pending = id;
};
export const wantsPickupMap = (id: string) => pending === id;

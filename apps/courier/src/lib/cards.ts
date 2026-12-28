import type { BoardOrder } from './board';

export type Card = { key: string; orders: BoardOrder[] };

/**
 * One card for each order in hand, and one for orders of the same group that are at the same step:
 * once one has left the shop and another has not, they are two cards.
 */
export function cardsOf(mine: BoardOrder[]): Card[] {
  const cards = new Map<string, Card>();
  for (const order of mine) {
    const key = order.group_id ? `${order.group_id}:${order.status}` : order.id;
    const card = cards.get(key);
    if (card) card.orders.push(order);
    else cards.set(key, { key, orders: [order] });
  }
  return [...cards.values()];
}

import { expect, it } from 'vitest';
import { ACCEPTS_OPTIONS, acceptsAr, paidByTransfer, payChoices } from './payment';

it('names what a shop takes', () => {
  expect(ACCEPTS_OPTIONS.map(acceptsAr)).toEqual(['كاش ومحفظة وإنستاباي', 'كاش ومحفظة', 'كاش وإنستاباي']);
});

it('offers the courier what the shop takes, and what was already chosen', () => {
  expect(payChoices(['cash', 'instapay'], null)).toEqual(['cash', 'instapay']);
  expect(payChoices(['cash', 'instapay'], 'wallet')).toEqual(['cash', 'wallet', 'instapay']);
});

it('has a transfer to photograph for a wallet or InstaPay only', () => {
  expect(['cash', 'wallet', 'instapay', null].map(paidByTransfer)).toEqual([false, true, true, false]);
});

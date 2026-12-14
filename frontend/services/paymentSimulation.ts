import type { Slot } from './workspace';

export const paymentMethods = ['Card', 'Wallet'];

export function bookingDetails(slot: Slot, title: string, method: string) {
  if (slot.fee > 0 && !paymentMethods.includes(method)) return null;
  // The existing booking command requires a method even for free slots.
  return { id: slot.id, title, method: method === 'Wallet' ? 'Demo wallet' : 'Demo card', decision: 'approve' };
}

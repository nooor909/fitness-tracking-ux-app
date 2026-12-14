import { request } from './api';

export const sections = [
  { name: 'Audit log', path: 'logs' },
  { name: 'Accounts', path: 'users' },
  { name: 'Payment reports', path: 'payments' },
] as const;
export type Section = typeof sections[number]['path'];
export type Account = { id: string; email: string; role: string; confirmed: boolean };
export type Audit = { id: number; event: string; subject: string; created_at: string };
export type Payment = { day: string; currency: string; method: string; payment_status: string;
  transactions: number; paid_amount: number; amount: number };
export type Results = { users: Account[]; logs: Audit[]; payments: Payment[] };
export const roles = ['client','fitness_coach','nutritionist','admin'];
export const roleLabel = (role: string) => role === 'fitness_coach' ? 'Fitness coach' :
  role.charAt(0).toUpperCase() + role.slice(1);

export async function loadAdmin(token: string, section: Section, offset: number) {
  const rows = await request<Results[Section]>(token, 'admin/' + section + '?offset=' + offset);
  return { users:[], logs:[], payments:[], [section]:rows } as Results;
}

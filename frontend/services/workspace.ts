import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from './api';
export type Slot = { id: string; starts_at: string; ends_at: string; fee: number };
export type Item = { title: string; instructions: string; position: number; video_url?: string };
export type Plan = {
  created_at?: string;
  id: string;
  title: string;
  kind: string;
  client_id?: string;
  listed?: boolean;
  workout_items: Item[];
  nutrition_items: Item[];
};
export type Snapshot = {
  goals: {
    id: string;
    title: string;
    goal_type: string;
    target: number | null;
    progress: number;
    due_on: string | null;
    completed_at: string | null;
  }[];
  entries: {
    id: string;
    title: string;
    kind: string;
    calories: number | null;
    minutes: number | null;
    notes: string | null;
    created_at: string;
  }[];
  measurements: { id: string; weight_kg: number; measured_at: string; bmi: number }[];
  plans: Plan[];
  clients: { id: string; display_name: string }[];
  directory: { role: string; id: string; title: string; speciality: string; plans: Plan[]; slots: Slot[] }[];
  sessions: {
    id: string;
    client_id: string;
    coach_id: string;
    title: string;
    starts_at: string;
    ends_at: string | null;
    status: string;
    rating: number | null;
    review: string | null;
  }[];
  payments: {
    id: string;
    appointment_id: string;
    payment_status: string;
    amount: number;
    currency: string;
    method: string;
  }[];
  messages: { session_id?: string; plan_id?: string; id: string; title: string; seen: boolean; created_at: string }[];
};
export function useWorkspace(token: string, enabled = true) {
  const [data, setData] = useState<Snapshot>();
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const lastAttempt = useRef({ signature: '', id: '' });
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const serial = ++sequence.current;
    try {
      const next = await request<Snapshot>(token, 'workspace');
      if (serial === sequence.current) {
        setData(next);
        setLoadError('');
      }
    } catch (error) {
      if (serial === sequence.current)
        setLoadError(error instanceof Error ? error.message : 'Could not load dashboard.');
    }
  }, [token]);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      clearInterval(timer);
      sequence.current++;
    };
  }, [refresh, enabled]);
  async function run(action: string, payload: object, success = 'Saved.') {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setMessage('');
    const signature = JSON.stringify([action, payload]);
    if (lastAttempt.current.signature !== signature)
      lastAttempt.current = {
        signature,
        id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      };
    try {
      const result = await request<{ paid?: boolean }>(token, 'workspace/' + action, {
        ...payload,
        requestId: lastAttempt.current.id,
      });
      lastAttempt.current.signature = '';
      const declined = result?.paid === false;
      setMessage(declined ? 'Simulated payment declined. Choose another method or retry.' : success);
      await refresh();
      return !declined;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save.');
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { data, message: loadError || message, busy, run, refresh };
}
export type Workspace = ReturnType<typeof useWorkspace>;
export const localDate = (value: string) => new Date(value).toLocaleString();


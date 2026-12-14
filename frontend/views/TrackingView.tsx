import { Text } from './AppText';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { request } from '../services/api';

import { Action, Field, colors } from './EntryLayout';

type Entry = { id: string; kind: 'meal' | 'workout'; title: string };

export function TrackingView({ token }: { token: string }) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    request<Entry[]>(token, 'tracking').then(data => {
      if (current) setRows(data);
    }).catch(error => { if (current) setMessage(error.message); });
    return () => { current = false; };
  }, [token, version]);
  async function save(kind: Entry['kind']) {
    setBusy(true);
    try {
      await request(token, 'tracking', { kind, title });
      setTitle('');
      setMessage('Entry saved.');
      setVersion(value => value + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save entry.');
    } finally {
      setBusy(false);
    }
  }
  return <View style={{ gap: 12 }}>
    <View style={{padding: 16, gap: 12, backgroundColor: colors.mist, borderRadius: 20}}><Field label="Entry title" placeholder="e.g. Morning Pilates" value={title} maxLength={120} onChangeText={setTitle} />
    <Action title="Log workout" disabled={busy || !title.trim()} onPress={() => save('workout')} />
    <Action title="Log meal" disabled={busy || !title.trim()} onPress={() => save('meal')} /></View>
    <Text accessibilityLiveRegion="polite">{message}</Text>
    {rows.map(entry => <Text style={{padding: 14, borderRadius: 14, backgroundColor: colors.sky, color: colors.ink}} key={entry.id}>{entry.kind} · {entry.title}</Text>)}
  </View>;
}

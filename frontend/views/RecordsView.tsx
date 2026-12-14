import { Text } from './AppText';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { request } from '../services/api';

import { colors } from './EntryLayout';

type Row = { id: string; title: string; starts_at?: string; kind?: string };
export function RecordsView({ resource, token }: { resource: 'plans' | 'sessions'; token: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState('Loading…');
  useEffect(() => {
    let active = true;
    request<Row[]>(token, resource).then(data => {
      if (active) {
        setRows(data);
        setMessage(data.length ? '' : `No ${resource} yet.`);
      }
    }).catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [resource, token]);
  return <View style={{ gap: 12 }}>
    {message ? <Text>{message}</Text> : null}
    {rows.map(row => <View key={row.id} style={{ gap: 6, padding: 18, borderRadius: 20, backgroundColor: colors.sky }}><Text style={{ fontSize: 13, color: colors.teal }}>{row.starts_at ? new Date(row.starts_at).toLocaleString() : row.kind}</Text><Text style={{ color: colors.ink, fontSize: 18, fontWeight: '600' }}>{row.title}</Text></View>)}
  </View>;
}

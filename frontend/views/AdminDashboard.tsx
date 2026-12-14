import { useEffect, useState } from 'react';
import { Text } from './AppText';
import { Action, Notice } from './EntryLayout';
import { Card } from './WorkflowControls';
import { AdminOperations, Invite } from './AdminOperations';
import { loadAdmin, type Section, type Results, type Payment } from '../services/admin';
import { request } from '../services/api';
import { localDate } from '../services/workspace';

function PaymentReport({ rows }: { rows: Payment[] }) {
  return <>
    <Card title="Simulated payments">
      <Text>Paid totals by currency · Cairo time</Text>
      {[...new Set(rows.map(r => r.currency))].map(currency => {
        const cents = rows.filter(r => r.currency === currency).reduce((sum,r) => sum + Math.round(r.paid_amount * 100),0);
        return <Text key={currency}>{(cents / 100).toFixed(2)} {currency}</Text>;
      })}
    </Card>
    {rows.map(r => <Card key={[r.day,r.currency,r.method,r.payment_status].join('/')} title={r.day + ' · ' + r.payment_status}>
      <Text>{r.method ?? 'Unspecified method'} · {r.transactions} transaction{r.transactions === 1 ? '' : 's'}</Text>
      <Text>{r.amount.toFixed(2)} {r.currency}</Text>
    </Card>)}
  </>;
}

export function AdminDashboard({ token, actor, section }: { token:string; actor:string; section:Section }) {
  const [offset, move] = useState(0);
  const [revision, update] = useState(0);
  const [data, show] = useState<Results>();
  const [error, fail] = useState('');
  const [notice, tell] = useState('');
  const [busy, lock] = useState(false);
  const refresh = () => update(v => v+1);
  useEffect(() => {
    let active = true;
    show(undefined);
    fail('');
    loadAdmin(token,section,offset).then(rows => {
      if (active) show(rows);
    }).catch(e => { if (active) fail(e.message); });
    return () => {active = false;};
  },[token,section,offset,revision]);
  async function execute(path:string, payload:object, message:string) {
    if (busy) return false;
    lock(true);
    tell('');
    try {
      await request(token,'admin/'+path,payload);
      tell(message);
      refresh();
      return true;
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Account action failed.');
      return false;
    } finally { lock(false); }
  }
  return <>
    {section === 'users' && <Invite busy={busy} execute={execute} />}
    {!!notice && <Notice>{notice}</Notice>}
    {error ? <Notice>{error}</Notice> : !data ? <Text>Loading…</Text> : <>
      {!data[section].length && <Text>No records to show.</Text>}
      {data.logs.map(log => <Card key={log.id} title={log.event}>
        <Text>{localDate(log.created_at)}</Text>
        <Text>Record · {log.subject}</Text>
      </Card>)}
      {data.users.map(account => <AdminOperations key={account.id} account={account} actor={actor}
        busy={busy} execute={execute} />)}
      {!!data.payments.length && <PaymentReport rows={data.payments} />}
      {offset > 0 && <Action title="Previous page" secondary onPress={() => move(offset-50)} />}
      {section !== 'payments' && data[section].length === 50 && <Action title="Next page" secondary onPress={() => move(offset+50)} />}
    </>}
    <Action secondary title="Refresh" disabled={busy} onPress={refresh} />
  </>;
}

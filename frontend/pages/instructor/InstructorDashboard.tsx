import { useState } from 'react';
import { RolePages, type StaffProps } from '../../navigation/RolePages';
import { AccountCenter } from '../shared/AccountCenter';
import { localDate, useWorkspace, type Snapshot } from '../../services/workspace';
import { Text } from '../../views/AppText';
import { Action, Notice } from '../../views/EntryLayout';
import { Card } from '../../views/WorkflowControls';
import { Inbox } from '../../views/FitnessDashboard';
import { PlanDetails, PlansPanel } from '../../views/PlansPanel';
import { SessionsPanel } from '../../views/SessionsPanel';

function ClientList({ data, open }: { data: Snapshot; open: (id: string) => void }) {
  const [selected, select] = useState('');
  const client = data.clients.find(c => c.id === selected);
  if (!client) return <Card title="Your clients">
    {!data.clients.length && <Text>Clients appear here when they request a session or receive a plan.</Text>}
    {data.clients.map(c => <Action key={c.id} title={c.display_name} secondary onPress={() => select(c.id)} />)}
  </Card>;
  const plans = data.plans.filter(p => p.client_id === selected);
  const sessions = data.sessions.filter(s => s.client_id === selected);
  return <>
    <Action secondary title="All clients" onPress={() => select('')} />
    <Card title={client.display_name}>
      <Text>Assigned plans</Text>
      {!plans.length && <Text>No plans assigned yet.</Text>}
      {plans.map(p => <PlanDetails key={p.id} plan={p} />)}
      <Text>Appointments</Text>
      {!sessions.length && <Text>No appointments yet.</Text>}
      {sessions.map(s => <Action key={s.id} title={s.title + ' · ' + localDate(s.starts_at) + ' · ' + s.status}
        secondary onPress={() => open(s.id)} />)}
    </Card>
  </>;
}

export function InstructorDashboard({ token, profile, session }: StaffProps) {
  const work = useWorkspace(token);
  const [page, select] = useState('Home');
  const [focused, focus] = useState('');
  const { data } = work;
  const instructor = data?.directory.find(i => i.id === profile.id);
  const nutrition = profile.role === 'nutritionist';
  const role = nutrition ? 'Nutritionist' : 'Fitness coach';
  const open = (id: string) => { focus(id); select('Sessions'); };
  const active = (data?.sessions ?? []).filter(s =>
    ['requested','booked','proposed'].includes(s.status) && Date.parse(s.ends_at ?? s.starts_at) > Date.now()
  ).sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const requests = active.filter(s => s.status === 'requested' && Date.parse(s.starts_at) > Date.now());
  const booked = active.filter(s => s.status === 'booked');
  const today = booked.filter(s => new Date(s.starts_at).toDateString() === new Date().toDateString());
  const next = booked.find(s => Date.parse(s.starts_at) > Date.now());
  function appointment(s: Snapshot['sessions'][number]) {
    const name = data?.clients.find(c => c.id === s.client_id)?.display_name ?? 'Client';
    return <Action secondary key={s.id} title={name + ' · ' + s.title + ' · ' + localDate(s.starts_at)}
      onPress={() => open(s.id)} />;
  }
  const pages = [
    { name: 'Home', content: <>
      <Card title={instructor?.title ?? role}>
        <Text>{role} · {new Date().toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric' })}</Text>
        {!instructor && <Action title="Set up your public profile" onPress={() => select('Profile')} />}
        <Text>Next appointment</Text>
        {next ? appointment(next) : <Text>No upcoming confirmed appointments.</Text>}
      </Card>
      <Card title="Today’s schedule">
        {today.length ? today.map(appointment) : <Text>No confirmed sessions today.</Text>}
      </Card>
      <Card title="Requests awaiting a reply">
        {requests.length ? requests.map(appointment) : <Text>You’re all caught up.</Text>}
      </Card>
      <Inbox work={work} open={open} />
      <Action title="Refresh" secondary onPress={work.refresh} />
    </> },
    { name:'Sessions', content: data && <SessionsPanel work={work} actor={profile.id} staff
      focused={focused} clearFocus={() => focus('')} /> },
    { name:'My clients', content: data && <ClientList data={data} open={open} /> },
    { name:'Plans', content: data && <PlansPanel work={work} staff nutrition={nutrition} /> },
    { name:'Profile', content: <AccountCenter session={session} initialPage="Profile"
      staff={{role:profile.role, work}} onClose={() => select('Home')} /> },
  ];
  return <RolePages profile={profile} selectedPage={page}
    onSelect={name => { focus(''); select(name); void work.refresh(); }}
    pages={pages.map(({name, content}) => ({name, content:<>
      {!!work.message && <Notice>{work.message}</Notice>}
      {data || name === 'Profile' ? content : work.message ?
        <Action title="Retry" onPress={work.refresh} /> : <Text>Loading dashboard…</Text>}
    </>}))} />;
}

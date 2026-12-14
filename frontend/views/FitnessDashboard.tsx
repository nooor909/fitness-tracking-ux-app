import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from './AppText';
import { Action, Notice } from './EntryLayout';
import { Card } from './WorkflowControls';
import { RolePages, type DashboardProps } from '../navigation/RolePages';
import { Week, LogForms, ProgressPanel } from './ProgressPanel';
import { PlansPanel } from './PlansPanel';
import { SessionsPanel } from './SessionsPanel';
import { useWorkspace, localDate, type Workspace } from '../services/workspace';
export function Inbox({ work, open }: { work: Workspace; open?: (id: string) => void }) {
  return (
    <Card title="Notifications">
      {!work.data?.messages.length && <Text>No new updates.</Text>}
      {work.data?.messages.map((m) => (
        <View key={m.id}>
          <Text>
            {m.seen ? 'Read' : 'New'} · {m.title}
          </Text>
          {open && m.session_id && work.data?.sessions.some(s => s.id === m.session_id) &&
            <Action title="Open appointment" secondary onPress={() => open(m.session_id!)} />}
          {!m.seen && (
            <Action title="Mark read" secondary onPress={() => work.run('read', { id: m.id })} />
          )}
          <Action title="Dismiss" secondary onPress={() => work.run('dismiss', { id: m.id })} />
        </View>
      ))}
    </Card>
  );
}
export function FitnessDashboard({
  token,
  profile,
  onProfile,
  accountScreen,
  accountPage,
  onCloseAccount,
}: {
  onProfile?: () => void;
  accountScreen?: ReactNode;
  accountPage?: string;
  onCloseAccount?: () => void;
} & DashboardProps) {
  const work = useWorkspace(token),
    data = work.data;
  const staff = profile.role !== 'client';
  const [selected, select] = useState('Home');
  const pages = ['Home', ...(staff ? [] : ['Tracking']), 'Plans', 'Sessions'];
  const next = data?.sessions
    .filter(
      (s) =>
        new Date(s.starts_at).getTime() > Date.now() &&
        ['booked', 'requested', 'proposed'].includes(s.status),
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const today=new Date();
  const calendarDay=(date:Date)=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
  const schedule=(data?.plans??[]).flatMap(plan=>{
    const day=1+calendarDay(today)-calendarDay(new Date(plan.created_at??today));
    return [...plan.workout_items,...plan.nutrition_items]
      .filter(item=>item.position===day)
      .map(item=>({key:plan.id+item.position,title:plan.title+' · '+item.title}));
  });
  const common = (
    <>
      {work.message && <Notice>{work.message}</Notice>}
      {!data && (work.message ? <Action title="Reload dashboard" onPress={work.refresh}/> : <Text>Loading dashboard…</Text>)}
    </>
  );
  const home = data && (
    <>
      <Card title={'Welcome, ' + (profile.clientProfile?.display_name ?? profile.email)}>
        <Text>
          {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </Text>
        {profile.clientProfile && <Text>Primary goal · {profile.clientProfile.primary_goal}</Text>}
      </Card>
      {next && (
        <Card title="Next appointment">
          <Text>
            {next.title} · {localDate(next.starts_at)} · {next.status}
          </Text>
          <Action title="Open sessions" onPress={() => select('Sessions')} />
        </Card>
      )}
      {!staff && (
        <>
          <Card title="Today's schedule">
            {schedule.map(item=><Text key={item.key}>{item.title}</Text>)}
            {!schedule.length && <Text>No activities scheduled for today.</Text>}
          </Card>
          <Week work={work} />
          <LogForms work={work} />
        </>
      )}
      <Inbox work={work} />
      <Action secondary title="Refresh" onPress={work.refresh} />
    </>
  );
  return (
    <RolePages
      profile={profile}
      onProfile={onProfile}
      selectedPage={selected}
      overlay={accountScreen}
      overlayPage={accountPage}
      onSelect={name => {
        if (accountScreen) onCloseAccount?.();
        select(name);
        if (name === 'Sessions' || name === 'Plans') void work.refresh();
      }}
      pages={pages.map((name) => ({
        name,
        content: (
          <>
            {common}
            {data &&
              (name === 'Home' ? (
                home
              ) : name === 'Tracking' ? (
                <ProgressPanel work={work} />
              ) : name === 'Plans' ? (
                <PlansPanel work={work} staff={staff} />
              ) : (
                <SessionsPanel work={work} actor={profile.id} staff={staff} />
              ))}
          </>
        ),
      }))}
    />
  );
}



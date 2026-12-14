import { useState } from 'react';
import { Text } from './AppText';
import { Action } from './EntryLayout';
import { Card, Form } from './WorkflowControls';
import { Choices } from '../pages/client/ClientOnboarding';
import { roles, roleLabel, type Account } from '../services/admin';

type Execute = (path: string, payload: object, success: string) => Promise<boolean>;

export function Invite({ busy, execute }: {busy:boolean; execute: Execute}) {
  return <Form title="Invite instructor" busy={busy} fields={[
    {key:'email',label:'Instructor email'},
    {key:'role',label:'Instructor role',options:['Fitness coach','Nutritionist']},
  ]} onSave={v => execute('invite',{email:v.email,role:v.role === 'Fitness coach' ? 'fitness_coach':'nutritionist'},'Invitation sent.')} />;
}

export function AdminOperations({ account, actor, busy, execute }: {
  account: Account; actor: string; busy:boolean; execute: Execute;
}) {
  const [mode, setMode] = useState<'closed'|'edit'|'role'|'delete'>('closed');
  const [role, choose] = useState(account.role);
  const self = account.id === actor;
  return <Card title={account.email}>
    <Text>{roleLabel(account.role)} · {account.confirmed ? 'Confirmed' : 'Awaiting confirmation'}{self ? ' · You' : ''}</Text>
    {!self && mode === 'closed' && <Action secondary title="Manage account" onPress={() => setMode('edit')} />}
    {mode === 'edit' && <>
      <Choices options={roles.map(roleLabel)} value={roleLabel(role)}
        onChange={label => choose(roles.find(r => roleLabel(r) === label)!)} />
      <Action title="Review role change" disabled={role === account.role} onPress={() => setMode('role')} />
      <Action secondary title="Delete account" onPress={() => setMode('delete')} />
    </>}
    {(mode === 'role' || mode === 'delete') && <>
      <Text>{mode === 'role' ? 'Change ' + account.email + ' from ' + roleLabel(account.role) + ' to ' + roleLabel(role) + '?' :
        'Permanently delete ' + account.email + ' and linked plans and sessions? This cannot be undone.'}</Text>
      <Action title={mode === 'role' ? 'Confirm role change' : 'Permanently delete'} disabled={busy}
        onPress={async () => {
          if (await execute('users/' + account.id + '/' + mode, {role}, mode === 'role' ? 'Role changed.' : 'Account deleted.'))
            setMode('closed');
        }} />
    </>}
    {mode !== 'closed' && <Action secondary title="Cancel" disabled={busy}
      onPress={() => { choose(account.role); setMode('closed'); }} />}
  </Card>;
}

import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Action as Button } from '../views/EntryLayout';
import { Text } from '../views/AppText';
import type { Session } from '@supabase/supabase-js';
import { request } from '../services/api';
import { supabase } from '../auth/supabase';
import { ClientDashboard } from '../pages/client/ClientDashboard';
import { ClientOnboarding } from '../pages/client/ClientOnboarding';
import { AccountCenter, type AccountPage } from '../pages/shared/AccountCenter';
import { InstructorDashboard } from '../pages/instructor/InstructorDashboard';
import { AdminPages } from '../pages/admin/AdminPages';
import type { DashboardProps } from './RolePages';

export function Dashboard({ session, account, onProfile, onCloseAccount }: {
  session: Session;
  account: { page: AccountPage; key: number } | null;
  onProfile: () => void;
  onCloseAccount: () => void;
}) {
  const [profile, setProfile] = useState<DashboardProps['profile']>();
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState(0);
  const token = session.access_token;
  const role = session.user.app_metadata.app_role;
  const instructor = ['fitness_coach', 'coach', 'nutritionist'].includes(role);
  useEffect(() => {
    if (instructor) return;
    let active = true;
    request<DashboardProps['profile']>(token, 'profile').then(data => {
      if (active) { setProfile(data); setMessage(''); }
    }).catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [token, retry, account?.key, instructor]);
  // Use Auth for initial navigation. The API verifies the user and role on every workspace request.
  if (instructor) return <InstructorDashboard session={session} token={token} profile={{
    id: session.user.id, email: session.user.email ?? '', role: role === 'coach' ? 'fitness_coach' : role,
  }} />;
  const accountScreen = account && <AccountCenter key={account.key} initialPage={account.page} session={session}
    profile={profile?.clientProfile ?? null} onClose={onCloseAccount}
    onProfileSaved={value => setProfile(current => current && { ...current, clientProfile: value })} />;
  let main;
  if (message || !profile) main = <View>
    <Text>{message || 'Loading profile…'}</Text>
    {message ? <Button title="Retry" onPress={() => setRetry(value => value + 1)} /> : null}
    <Button title="Sign out" onPress={() => supabase?.auth.signOut({ scope: 'local' })} />
  </View>;
  else if (profile.role === 'admin') main = <AdminPages session={session} token={token} profile={profile} />;
  else if (['fitness_coach', 'nutritionist'].includes(profile.role)) main = <InstructorDashboard session={session} token={token} profile={profile} />;
  else if (!profile.clientProfile) {
    const name = session.user.user_metadata?.full_name;
    main = <ScrollView keyboardShouldPersistTaps="handled"><ClientOnboarding token={token} initialName={typeof name === 'string' ? name : ''}
      onComplete={clientProfile => setProfile({ ...profile, clientProfile })} /></ScrollView>;
  }
  else return <ClientDashboard token={token} profile={profile} onProfile={onProfile}
    onCloseAccount={onCloseAccount} accountScreen={accountScreen} accountPage={account?.page} />;
  return <>
    <View style={{ flex: 1, display: account ? 'none' : 'flex' }}>{main}</View>
    {accountScreen}
  </>;
}




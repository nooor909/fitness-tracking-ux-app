import {decimal} from '../../services/formValidation';
import { PlanDetails } from '../../views/PlansPanel';
import { Form } from '../../views/WorkflowControls';
import { Inbox } from '../../views/FitnessDashboard';
import { useWorkspace, type Workspace } from '../../services/workspace';
import { usePreferences,weightLabel } from '../../services/preferences';
import Ionicons from '@expo/vector-icons/Ionicons';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { useEffect, useState } from 'react';
import { BackHandler, Image, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { emailRedirect, supabase } from '../../auth/supabase';
import { request } from '../../services/api';
import { Text, heading } from '../../views/AppText';
import { Action, Field, Notice, colors } from '../../views/EntryLayout';
import { Choices, type ClientProfile } from '../client/ClientOnboarding';

export type AccountPage = 'Profile' | 'Notifications';
type Page = AccountPage | 'Achievements & stats' | 'Edit profile' | 'Personal details' | 'Profile photo'
  | 'Units & accessibility' | 'Help & support' | 'Health & fitness info' | 'Settings' | 'Account & security' | 'Theme / appearance'
  | 'Notification preferences' | 'Public listing' | 'Privacy & data' | 'Delete account';
type Stats = { workouts: number; meals: number; goals: number };
type Reminder = { id: string; title: string; starts_at: string };

const goals = ['Build strength', 'Improve endurance', 'Eat more balanced meals', 'Build a routine'];
const focuses = ['Workouts', 'Nutrition', 'Both'];

function MenuRow({ title, icon, onPress }: {
  title: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <Ionicons name={icon} size={20} color={colors.teal} />
    <Text style={styles.rowTitle}>{title}</Text>
    <Ionicons name="chevron-forward" size={18} color={colors.teal} />
  </Pressable>;
}

function Avatar({ uri }: { uri: string | null }) {
  return <View style={styles.avatar}>
    {uri ? <Image source={{ uri }} style={styles.avatar} accessibilityLabel="Profile photo" />
      : <Ionicons name="person-outline" color={colors.ink} size={36} />}
  </View>;
}

type Staff = { role: string; work?: Workspace };

export function AccountCenter({ initialPage, session, profile, onProfileSaved, onClose, staff }: {
  initialPage: AccountPage; session: Session; profile?: ClientProfile | null;
  onProfileSaved?: (value: ClientProfile) => void; onClose: () => void;
  staff?: Staff;
}) {
  const professional = staff?.work?.data?.directory.find(item => item.id === session.user.id);
  const role = staff?.role === 'admin' ? 'Administrator' : staff?.role === 'nutritionist' ? 'Nutritionist' : 'Fitness coach';
  const fullName = session.user.user_metadata.full_name;
  const staffName = professional?.title || (typeof fullName === 'string' && fullName.trim()) || role;
  const [stack, setStack] = useState<Page[]>([initialPage]);
  const page = stack[stack.length - 1];
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, reload] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [name, setName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState('');
  const [height, setHeight] = useState(profile ? String(profile.height_cm) : '');
  const [weight, setWeight] = useState(profile ? String(profile.weight_kg) : '');
  const [goal, setGoal] = useState(profile?.primary_goal ?? '');
  const [focus, setFocus] = useState(profile?.app_focus ?? '');
  const [showReminders, setShowReminders] = useState(profile?.session_reminders !== false);
  const owner = session.user.id;
  const email = session.user.email;
  const token = session.access_token;
  const work=useWorkspace(token, page === 'Notifications');
  const prefs=usePreferences();
  async function preference(data:Record<string,unknown>) {
    const result=await supabase!.auth.updateUser({data});
    if(result.error){setMessage(result.error.message);return false;}
    setMessage('Preference saved.');return true;
  }
  const photoPath = owner + '/avatar';

  function open(next: Page) {
    if (staff && next === 'Edit profile') {
      setName(staffName);
      setBio(professional?.speciality ?? '');
    }
    if (next === 'Personal details') setName(profile?.display_name ?? '');
    if (next === 'Health & fitness info') {
      setHeight(profile ? String(profile.height_cm) : '');
      setWeight(profile ? String(profile.weight_kg) : '');
      setGoal(profile?.primary_goal ?? '');
      setFocus(profile?.app_focus ?? '');
    }
    if (next === 'Notification preferences') setShowReminders(profile?.session_reminders !== false);
    setMessage('');
    setStack(previous => [...previous, next]);
  }

  function back() {
    if (busy) return;
    setMessage('');
    if (stack.length === 1) onClose();
    else setStack(previous => previous.slice(0, -1));
  }

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  });

  useEffect(() => {
    let active = true;
    async function loadPhoto() {
      if (!supabase) return;
      try {
        const bucket = supabase.storage.from('profile-photos');
        const { data, error } = await bucket.list(owner, { search: 'avatar' });
        if (error) throw error;
        if (!data.some(item => item.name === 'avatar')) return;
        const signed = await bucket.createSignedUrl(photoPath, 3600);
        if (signed.error) throw signed.error;
        if (active) setPhoto(signed.data.signedUrl);
      } catch (error) {
        if (active) setPhotoError(error instanceof Error ? error.message : 'Could not load your photo.');
      }
    }
    void loadPhoto();
    return () => { active = false; };
  }, [owner, photoPath]);

  useEffect(() => {
    let active = true;
    if (page === 'Achievements & stats') {
      setStats(null);
      request<Stats>(token, 'profile/activity').then(data => { if (active) setStats(data); })
        .catch(error => { if (active) setMessage(error.message); });
    } else if (page === 'Notifications' && profile?.session_reminders !== false) {
      setReminders(null);
      request<Reminder[]>(token, 'notifications').then(data => { if (active) setReminders(data); })
        .catch(error => { if (active) setMessage(error.message); });
    }
    return () => { active = false; };
  }, [page, profile?.session_reminders, revision, token]);

  async function run(task: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try { setMessage(await task()); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not complete the request. Please try again.'); }
    finally { setBusy(false); }
  }

  function save(fields: Record<string, unknown>) {
    return run(async () => {
      const updated = await request<ClientProfile>(token, 'profile/edit', fields);
      onProfileSaved?.(updated);
      return 'Changes saved.';
    });
  }

  function choosePhoto() {
    if (!supabase || busy) return;
    const bucket = supabase.storage.from('profile-photos');
    // On web the picker must open directly from the button press.
    void run(async () => {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.55 });
      if (result.canceled) return '';
      const image = result.assets[0];
      if (!image.base64) throw new Error('Could not read that image.');
      const bytes = decode(image.base64);
      if (bytes.byteLength > 2 * 1024 * 1024) throw new Error('Choose a photo smaller than 2 MB.');
      // Expo web returns the original file; native exposes a JPEG representation.
      const contentType = Platform.OS === 'web' ? image.mimeType : 'image/jpeg';
      if (!contentType || !['image/jpeg', 'image/png', 'image/webp'].includes(contentType))
        throw new Error('Choose a JPG, PNG or WebP photo.');
      const upload = await bucket.upload(photoPath, bytes, { contentType, upsert: true });
      if (upload.error) throw upload.error;
      const signed = await bucket.createSignedUrl(photoPath, 3600, { download: false });
      if (signed.error) throw signed.error;
      setPhoto(signed.data.signedUrl);
      setPhotoError('');
      return 'Profile photo saved.';
    });
  }

  function removePhoto() {
    if (!supabase) return;
    const bucket = supabase.storage.from('profile-photos');
    void run(async () => {
      const { error } = await bucket.remove([photoPath]);
      if (error) throw error;
      setPhoto(null);
      return 'Profile photo removed.';
    });
  }

  const row = (title: Page, icon: keyof typeof Ionicons.glyphMap) =>
    <MenuRow title={title} icon={icon} onPress={() => open(title)} />;
  const submit = (title: string, onPress: () => void, disabled = false) =>
    <Action title={busy ? 'Please wait…' : title} onPress={onPress} disabled={busy || disabled} />;
  const body = (value: string) => <Text style={styles.body}>{value}</Text>;
  const editUnavailable = !profile && <View style={styles.card}>{body('Complete profile setup to edit these details.')}</View>;
  let content;

  switch (page) {
    case 'Profile':
      content = <>
        <View style={styles.card}>
          <View style={styles.identity}>
            <Avatar uri={photo} />
            <View style={styles.identityText}>
              <Text style={styles.name}>{staff ? staffName : profile?.display_name || 'My account'}</Text>
              {email && <Text style={styles.caption}>{email}</Text>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" style={styles.icon} onPress={() => open('Settings')}>
              <Ionicons name="settings-outline" size={22} color={colors.ink} />
            </Pressable>
          </View>
          {staff && <View style={styles.metrics}>
            <View style={styles.metric}><Text style={styles.caption}>Role</Text><Text style={styles.value}>{role}</Text></View>
          </View>}
          {professional && body(professional.speciality)}
          {profile && <View style={styles.metrics}>
            {[['Height', prefs.imperial?(profile.height_cm/2.54).toFixed(1)+' in':profile.height_cm+' cm'], ['Weight', weightLabel(profile.weight_kg,prefs.imperial)], ['BMI', String(profile.bmi)]].map(([label, value]) =>
              <View style={styles.metric} key={label}><Text style={styles.caption}>{label}</Text><Text style={styles.value}>{value}</Text></View>)}
          </View>}
        </View>
        {!staff && row('Achievements & stats', 'trophy-outline')}
        {professional && row('Public listing', 'eye-outline')}
        {row('Edit profile', 'create-outline')}
      </>;
      break;
    case 'Public listing':
      content = professional && <View style={styles.card}>
        <Text style={styles.name}>{professional.title}</Text>
        {body(role)}
        {body(professional.speciality)}
        {professional.plans.map(plan => <PlanDetails key={plan.id} plan={plan} />)}
        {professional.slots.slice(0, 5).map(slot => <Text key={slot.id}>{new Date(slot.starts_at).toLocaleString()} · {slot.fee} EGP</Text>)}
      </View>;
      break;
    case 'Achievements & stats':
      content = stats ? <View style={styles.card}>
        {[[stats.workouts, 'Workouts logged'], [stats.meals, 'Meals logged'], [stats.goals, 'Goals completed']].map(([count, label]) =>
          <View style={styles.stat} key={label}><Text style={styles.value}>{count}</Text><Text style={styles.body}>{label}</Text></View>)}
      </View> : message ? submit('Retry', () => { setMessage(''); reload(value => value + 1); }) : body('Loading your activity…');
      break;
    case 'Edit profile':
      if (staff?.work) {
        const dashboard = staff.work;
        content = dashboard.data ? <View style={styles.form}>
          <Field label="Public display name" value={name} onChangeText={setName} maxLength={80} />
          <Field label="Speciality and introduction" value={bio} onChangeText={setBio} multiline maxLength={500} />
          <Action title="Save profile" disabled={dashboard.busy || !name.trim() || !bio.trim()}
            onPress={async () => {
              if (await dashboard.run('professional', { title: name.trim(), speciality: bio.trim() }, 'Public profile updated.')) back();
            }} />
        </View> : body('Load the dashboard before editing your listing.');
      } else if (staff) {
        content = <View style={styles.form}>
          <Field label="Display name" value={name} onChangeText={setName} maxLength={80} />
          {submit('Save profile', () => void run(async () => {
            const { error } = await supabase!.auth.updateUser({data:{full_name:name.trim()}});
            if (error) throw error;
            back();
            return 'Profile updated.';
          }), !name.trim())}
        </View>;
      } else content = <>{row('Personal details', 'id-card-outline')}{row('Profile photo', 'camera-outline')}{row('Health & fitness info', 'heart-outline')}</>;
      break;
    case 'Personal details':
      content = editUnavailable || <View style={styles.form}>
        <Text style={styles.onDark}>{email}</Text>
        <Field label="Display name" value={name} onChangeText={setName} autoComplete="name" maxLength={80} />
        {submit('Save personal details', () => void save({ section: 'personal', display_name: name }), !name.trim())}
      </View>;
      break;
    case 'Profile photo':
      content = <View style={styles.card}>
        <Avatar uri={photo} />
        {photoError && <Notice>{photoError}</Notice>}
        {submit('Choose a photo', choosePhoto)}
        {photo && <MenuRow title="Remove photo" icon="trash-outline" onPress={removePhoto} />}
      </View>;
      break;
    case 'Health & fitness info': {
      const cm = decimal(height);
      const kg = decimal(weight);
      const valid = cm >= 50 && cm <= 275 && kg >= 10 && kg <= 650;
      content = editUnavailable || <View style={styles.form}>
        <Field label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
        <Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
        <Text style={styles.onDark}>{valid ? 'Estimated BMI · ' + (kg / (cm / 100) ** 2).toFixed(1) : 'Enter a height of 50–275 cm and a weight of 10–650 kg.'}</Text>
        <Text style={styles.onDark}>Primary goal</Text>
        <Choices options={goals} value={goal} onChange={setGoal} />
        <Text style={styles.onDark}>App focus</Text>
        <Choices options={focuses} value={focus} onChange={setFocus} />
        {submit('Save health & fitness info', () => void save({ section: 'fitness', height_cm: cm, weight_kg: kg, primary_goal: goal, app_focus: focus }), !valid)}
      </View>;
      break;
    }
    case 'Settings':
      content = <>
        {row('Account & security', 'lock-closed-outline')}
        {row('Theme / appearance', 'color-palette-outline')}
        {!staff && <>
          {row('Notification preferences', 'notifications-outline')}
          {row('Units & accessibility','options-outline')}
          {row('Help & support','help-circle-outline')}
          {row('Privacy & data', 'shield-checkmark-outline')}
        </>}
        {submit('Sign out', () => void run(async () => {
          if (!supabase) throw new Error('Account services are unavailable.');
          const { error } = await supabase.auth.signOut({ scope: 'local' });
          if (error) throw error;
          return '';
        }))}
      </>;
      break;
    case 'Account & security':
      content = <>
        <View style={styles.card}>
          {body('Change your password using a secure link sent to your account email.')}
          {submit('Send password reset email', () => void run(async () => {
            if (!supabase || !email) throw new Error('Account email is unavailable.');
            const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: emailRedirect });
            if (error) throw error;
            return 'Password reset link sent. Check your email.';
          }), !email)}
        </View>
        <Form busy={busy} title="Change email address" fields={[{key:'email',label:'New email address'}]} onSave={async v=>{
 const result=await supabase!.auth.updateUser({email:v.email.trim()},{emailRedirectTo:emailRedirect});
 setMessage(result.error?.message??'Check your email to confirm the change.');return !result.error;
 }}/>
        {!staff && row('Delete account', 'trash-outline')}
      </>;
      break;
    case 'Theme / appearance':
      content=<Form busy={busy} title="Choose appearance" fields={[{key:'theme',label:'Dashboard appearance',options:['Midnight neon','High contrast'],initial:prefs.contrast?'High contrast':'Midnight neon'}]} onSave={preference}/>;break;
    case 'Units & accessibility':
      content=<Form busy={busy} title="Display preferences" fields={[{key:'units',label:'Display units',options:['Metric','Imperial'],initial:prefs.imperial?'Imperial':'Metric'},{key:'size',label:'Text size',options:['Standard','Large'],initial:prefs.large?'Large':'Standard'}]} onSave={v=>preference({units:v.units,large_text:v.size==='Large'})}/>;break;
    case 'Help & support':
      content=body('Use Tracking to log meals, workouts and weight. Under Plans, create a goal or open a daily schedule. Under Sessions, choose an instructor and a time, then review your simulated payment. Open Notifications to see the instructor’s response.');break;
    case 'Notification preferences':
      content = editUnavailable || <View style={styles.card}>
        <View style={styles.identity}>
          <Text style={styles.rowTitle}>Session reminders</Text>
          <Switch accessibilityLabel="Show session reminders in the app" value={showReminders} onValueChange={setShowReminders}
            disabled={busy} trackColor={{ true: colors.teal, false: colors.ridge }} />
        </View>
        {body('Show booked sessions coming up in the next seven days in your notification inbox.')}
        {submit('Save preferences', () => void save({ section: 'notifications', session_reminders: showReminders }))}
      </View>;
      break;
    case 'Privacy & data':
      content = <View style={styles.card}>
        {body('This account stores your profile, notification preferences and activity. Use Edit profile to update your details or remove your photo.')}
        {row('Edit profile', 'create-outline')}<Form busy={busy} title="Change email address" fields={[{key:'email',label:'New email address'}]} onSave={async v=>{
 const result=await supabase!.auth.updateUser({email:v.email.trim()},{emailRedirectTo:emailRedirect});
 setMessage(result.error?.message??'Check your email to confirm the change.');return !result.error;
 }}/>
        {!staff && row('Delete account', 'trash-outline')}
      </View>;
      break;
    case 'Delete account':
      content=<Form title="Permanently delete my account" busy={busy} fields={[{key:'confirmation',label:'Type DELETE to permanently delete your account and fitness records'}]} onSave={async v=>{
 if(v.confirmation!=='DELETE'){setMessage('Type DELETE to confirm.');return false;}
 try {const removed=await supabase!.storage.from('profile-photos').remove([photoPath]);if(removed.error)throw removed.error;
 await request(token,'workspace/deleteAccount',v);await supabase!.auth.signOut({scope:'local'});return true;}
 catch(e){setMessage(e instanceof Error?e.message:'Deletion failed.');return false;}
 }}/>; 
      break;
    case 'Notifications':
      content = <><Inbox work={work}/>{work.message&&<Notice>{work.message}</Notice>}
        {row('Notification preferences', 'options-outline')}
        {profile?.session_reminders === false ? body('Session reminders are turned off.')
          : reminders ? reminders.length ? reminders.map(reminder =>
            <View key={reminder.id} style={styles.card}>
              <Text style={styles.caption}>Upcoming session</Text>
              <Text style={styles.name}>{reminder.title}</Text>
              {body(new Date(reminder.starts_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}
            </View>) : <View style={styles.card}>{body('You’re all caught up. No sessions are booked in the next seven days.')}</View>
          : message ? submit('Retry', () => { setMessage(''); reload(value => value + 1); }) : body('Loading notifications…')}
      </>;
      break;
  }

  const screen = <>
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={busy} onPress={back} style={styles.icon}>
      <Ionicons name="arrow-back" size={22} color={colors.ink} />
    </Pressable>
    <Text accessibilityRole="header" style={[heading, styles.body]}>{page === 'Profile' ? 'My profile' : page}</Text>
    {content}
    <Notice>{message}</Notice>
  </>;
  if (staff) return screen;
  return <ScrollView automaticallyAdjustKeyboardInsets key={page} style={styles.screen}
    keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>{screen}</ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 110, gap: 12 },
  card: { backgroundColor: colors.mist, padding: 18, borderRadius: 24, gap: 14 },
  form: { backgroundColor: colors.mist, padding: 16, borderRadius: 24, gap: 12 },
  body: { color: colors.ink },
  onDark: { color: colors.ink },
  caption: { color: colors.teal, fontSize: 13, lineHeight: 19 },
  name: { color: colors.ink, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityText: { flex: 1, minWidth: 0 },
  avatar: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.sky, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.mist, alignItems: 'center', justifyContent: 'center' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, alignItems: 'center', backgroundColor: colors.sky, borderRadius: 16, padding: 10 },
  value: { color: colors.ink, fontWeight: '700' },
  stat: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  row: { borderColor:colors.ridge,borderWidth:1,flexDirection: 'row', minHeight: 54, alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: colors.mist },
  rowTitle: { flex: 1, minWidth: 0, color: colors.ink, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  swatch: { width: 33, height: 33, borderRadius: 17, borderColor: colors.ridge, borderWidth: 1 },
});




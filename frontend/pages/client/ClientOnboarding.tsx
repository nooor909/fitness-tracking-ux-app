import {decimal} from '../../services/formValidation';
import { Text } from '../../views/AppText';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { request } from '../../services/api';
import { Action, colors, EntryLayout, Field, Notice, s } from '../../views/EntryLayout';
import { supabase } from '../../auth/supabase';

export type ClientProfile = {
  display_name: string; primary_goal: string; height_cm: number; weight_kg: number;
  bmi: number; app_focus: string; completed_at: string;
  session_reminders?: boolean;
};

export function Choices({ options, value, onChange }: { options: string[]; value: string; onChange: (v: string) => void }) {
  return <View style={{ gap: 8 }}>{options.map(option => <Pressable key={option} accessibilityRole="radio"
    accessibilityState={{ checked: value === option }} onPress={() => onChange(option)}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, minHeight: 50, borderRadius: 14,
      borderWidth:1,borderColor:value===option?colors.teal:colors.ridge,backgroundColor: value === option ? colors.ice : colors.sky }}>
    <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: value === option ? colors.teal : colors.muted,
      backgroundColor: value === option ? colors.teal : colors.sky }} />
    <Text style={[s.label, { flex: 1, color: value === option ? colors.teal : colors.ink }]}>{option}</Text>
  </Pressable>)}</View>;
}

export function ClientOnboarding({ token, initialName, onComplete }: {
  token: string; initialName: string; onComplete: (profile: ClientProfile) => void;
}) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState(initialName.slice(0, 80));
  const [goal, setGoal] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [focus, setFocus] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const cm = decimal(height), kg = decimal(weight);
  const validSize = cm >= 50 && cm <= 275 && kg >= 10 && kg <= 650;
  async function advance() {
    if (busy) return;
    setMessage('');
    if (step === 1 && (!name.trim() || !goal)) return setMessage('Enter your name and choose a goal.');
    if (step === 2 && !validSize) return setMessage('Enter a height between 50 and 275 cm and a weight between 10 and 650 kg.');
    if (step < 3) { setStep(step + 1); return; }
    if (!focus) return setMessage('Choose what you’d like to focus on.');
    setBusy(true);
    try {
      const profile = await request<ClientProfile>(token, 'profile/onboarding',
        { display_name: name.trim(), primary_goal: goal, height_cm: cm, weight_kg: kg, app_focus: focus });
      onComplete(profile);
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Unable to save your profile. Please try again.'); }
    finally { setBusy(false); }
  }
  return <EntryLayout title={['Your first goal', 'Your measurements', 'Your preferences'][step - 1]} step={step}>
    {step === 1 && <>
      <Field label="Your name" placeholder="Full name" autoComplete="name" maxLength={80} value={name} onChangeText={setName} />
      <Text style={s.body}>What would you most like to achieve?</Text>
      <Choices options={['Build strength', 'Improve endurance', 'Eat more balanced meals', 'Build a routine']} value={goal} onChange={setGoal} />
    </>}
    {step === 2 && <>
      <Field label="Height (cm)" placeholder="e.g. 170" keyboardType="decimal-pad" value={height} onChangeText={setHeight} />
      <Field label="Weight (kg)" placeholder="e.g. 65" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} />
      <Text style={s.body} accessibilityLiveRegion="polite">{validSize ? 'Calculated BMI · ' + (kg / (cm / 100) ** 2).toFixed(1)
        : 'Your BMI is calculated from your height and weight.'}</Text>
    </>}
    {step === 3 && <>
      <Text style={s.body}>Which part of the app would you like to focus on?</Text>
      <Choices options={['Workouts', 'Nutrition', 'Both']} value={focus} onChange={setFocus} />
    </>}
    <Notice>{message}</Notice>
    <Action title={busy ? 'Saving…' : step === 3 ? 'Save and open dashboard' : 'Continue'} disabled={busy} onPress={advance} />
    {step > 1 && <Action title="Back" secondary disabled={busy} onPress={() => { setMessage(''); setStep(step - 1); }} />}
    <Action title="Sign out" secondary disabled={busy} onPress={() => supabase?.auth.signOut({ scope: 'local' })} />
  </EntryLayout>;
}


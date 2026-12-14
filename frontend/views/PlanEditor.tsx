import { useState } from 'react';
import { View } from 'react-native';
import { Action, Field, Notice } from './EntryLayout';
import { Card } from './WorkflowControls';
import { Text } from './AppText';
import { Choices } from '../pages/client/ClientOnboarding';
import { validEmail } from '../services/formValidation';
import type { Plan, Workspace } from '../services/workspace';

const blank = () => ({title:'', instructions:'', video_url:''});
const visibility = ['Private to client', 'Publish plan content'];

export function PlanEditor({ plan, work, nutrition }: {plan?:Plan; work:Workspace; nutrition:boolean}) {
  const [opened, expand] = useState(false);
  const [email, address] = useState('');
  const [title, rename] = useState('');
  const [listing, choose] = useState(visibility[0]);
  const [days, setDays] = useState([blank()]);
  const [error, fail] = useState('');
  const label = plan ? 'Edit assigned plan' : nutrition ? 'Create and assign meal plan' : 'Create and assign workout';
  function start() {
    address('');
    rename(plan?.title ?? '');
    choose(visibility[plan?.listed ? 1 : 0]);
    const items = plan ? [...plan.workout_items,...plan.nutrition_items].sort((a,b) => a.position-b.position) : [];
    setDays(items.length ? items.map(i => ({title:i.title,instructions:i.instructions,video_url:i.video_url ?? ''})) : [blank()]);
    fail('');
    expand(true);
  }
  async function save() {
    if (!plan && !validEmail(email)) return fail('Enter the client’s account email.');
    if (!title.trim()) return fail('Enter a plan title.');
    const items = days.map(d => ({title:d.title.trim(), instructions:d.instructions.trim(),
      video_url:nutrition ? undefined : d.video_url.trim()}));
    for (const [index,item] of items.entries()) {
      const day = 'Day ' + (index+1);
      if (!item.title || item.title.length > 120 || !item.instructions)
        return fail(day + ' needs a name of up to 120 characters and instructions.');
      if (item.video_url) {
        try {
          if (new URL(item.video_url).protocol === 'https:' && item.video_url.startsWith('https://')) continue;
        } catch {}
        return fail(day + ' needs a complete HTTPS video link or an empty video field.');
      }
    }
    fail('');
    const ok = await work.run('plan', { id:plan?.id, clientId:plan?.client_id, email:email.trim(),
      title:title.trim(), listed:listing === visibility[1], items }, plan ? 'Plan updated.' : 'Plan assigned.');
    if (ok) expand(false);
    else fail('Could not save the plan. Check the recipient and plan details.');
  }
  function edit(index:number, key:keyof ReturnType<typeof blank>) {
    return (value:string) => setDays(old => old.map((d,i) => i === index ? {...d,[key]:value} : d));
  }
  if (!opened) return <Action secondary title={label} onPress={start} />;
  return <Card title={label}>
    {!plan && <Field label="Client account email" value={email} autoCapitalize="none" keyboardType="email-address" onChangeText={address} />}
    <Field label="Plan title" value={title} onChangeText={rename} />
    {days.map((d,i) => <View key={i} style={{gap:10}}>
      <Text>Day {i+1}</Text>
      <Field label={nutrition ? 'Meal name' : 'Exercise name'} value={d.title} onChangeText={edit(i,'title')} />
      <Field label={nutrition ? 'Recipe instructions' : 'Exercise instructions'} multiline value={d.instructions} onChangeText={edit(i,'instructions')} />
      {!nutrition && <Field label="HTTPS video link (optional)" autoCapitalize="none" value={d.video_url} onChangeText={edit(i,'video_url')} />}
      {days.length > 1 && <Action secondary title={'Remove day ' + (i+1)} onPress={() => setDays(days.filter((_,j) => i !== j))} />}
    </View>)}
    <Action secondary title="Add day" onPress={() => setDays([...days,blank()])} />
    <Choices options={visibility} value={listing} onChange={choose} />
    {listing === visibility[1] && <Text>All clients can see these instructions. Leave personal details out.</Text>}
    {!!error && <Notice>{error}</Notice>}
    <Action title={plan ? 'Save changes' : 'Assign plan'} disabled={work.busy} onPress={save} />
    <Action secondary title="Cancel" disabled={work.busy} onPress={() => expand(false)} />
  </Card>;
}

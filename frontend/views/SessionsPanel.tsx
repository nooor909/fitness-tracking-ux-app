import { SessionCheckout } from './SessionCheckout';
import { PlanDetails } from './PlansPanel';
import { useState } from 'react';
import { View } from 'react-native';
import { Action } from './EntryLayout';
import { Text } from './AppText';
import { Card, Form } from './WorkflowControls';
import { localDate, type Workspace } from '../services/workspace';

export function SessionsPanel({
  work,
  actor,
  staff = false, focused, clearFocus,
}: {
  work: Workspace;
  actor: string;
  staff?: boolean;
  focused?: string;
  clearFocus?: () => void;
}) {
  const data = work.data!;
  const [expanded, expand] = useState(false);
  const [proposing, propose] = useState('');
  const [topic, setTopic] = useState('');
  const [team, select] = useState('');
  const [slotId, setSlot] = useState<string>();
  const professional = data.directory.find((i) => i.id === (staff ? actor : team));
  const slot = professional?.slots.find(s => s.id === slotId);
  const actions = (id: string, action: string, title: string) => (
    <Action
      key={action}
      secondary
      title={title}
      disabled={work.busy}
      onPress={() => work.run(action, { id })}
    />
  );
  return (
    <>
      {focused && clearFocus ? <Action title="Show all appointments" secondary onPress={clearFocus} /> : staff ? (
        <Card title="Availability">

          {!professional && <Text>Save your professional profile in Profile first.</Text>}
          {professional && <Form title="Publish availability"
            busy={work.busy}
            fields={[
              { key: 'start', label: 'Start', calendar: 'datetime' },
              { key: 'end', label: 'End', calendar: 'datetime' },
              {
                key: 'fee',
                precision: 2,
                max: 99999999.99,
                label: 'Simulated fee (EGP)',
                numeric: true,
                initial: '0',
              },
            ]}
            onSave={(v) =>
              work.run('slot', {
                ...v,
                start: new Date(v.start).toJSON(),
                end: new Date(v.end).toJSON(),
              })
            }
          />}
          {professional?.slots.slice(0, expanded ? undefined : 3).map((s) => (
            <View key={s.id}>
              <Text>{localDate(s.starts_at)} – {new Date(s.ends_at).toLocaleTimeString()} · {s.fee} EGP</Text>
              {actions(s.id, 'withdraw', 'Withdraw slot')}
            </View>
          ))}
          {(professional?.slots.length ?? 0) > 3 && <Action secondary title={expanded ? 'Show fewer slots' : 'Show all slots'} onPress={() => expand(!expanded)} />}
        </Card>
      ) : (
        <Card title="Available instructors">
          {!data.directory.length && <Text>No instructors have published a profile yet.</Text>}
          {data.directory.map((i) => (
            <Action
              key={i.id}
              secondary
              title={i.title + ' · ' + (i.role === 'nutritionist' ? 'Nutritionist' : 'Fitness coach')}
              onPress={() => {
                select(i.id); expand(false);
                setTopic('');
                setSlot(undefined);
              }}
            />
          ))}
          {professional && (
            <Card title={professional.title}>
              <Text>{professional.speciality}</Text>
              {professional.plans.map((plan) => (
                <View key={plan.id}>
                  <PlanDetails plan={plan} />
                  <Action
                    secondary
                    title="Choose a consultation for this plan"
                    onPress={() => {
                      setTopic(plan.title);
                      setSlot(undefined);
                    }}
                  />
                </View>
              ))}
              {topic.length > 0 && <Text>Choose a time for {topic}.</Text>}
              {!professional.slots.length && <Text>No available appointments.</Text>}
              {professional.slots.slice(0, expanded ? undefined : 5).map((s) => (
                <Action
                  key={s.id}
                  title={localDate(s.starts_at) + ' · ' + s.fee + ' EGP'}
                  secondary
                  onPress={() => setSlot(s.id)}
                />
              ))}
              {professional.slots.length > 5 && <Action secondary title={expanded ? 'Show fewer slots' : 'More times'} onPress={() => expand(!expanded)} />}
            </Card>
          )}
          {slot && professional && <SessionCheckout key={slot.id} work={work} slot={slot}
            instructor={professional.title} close={() => setSlot(undefined)}
            topic={topic || (professional.role === 'nutritionist' ? 'Nutrition consultation' : 'Fitness coaching')} />}
        </Card>
      )}
      {['Upcoming sessions', 'Session history'].map((group, index) => (
        <Card key={group} title={group}>
          {data.sessions
            .filter((s) => {
              if (focused && focused !== s.id) return false;
              const active =
                ['booked', 'requested', 'proposed'].includes(s.status) &&
                new Date(s.ends_at ?? s.starts_at).getTime() > Date.now();
              return active === !index;
            })
            .sort((a, b) =>
              index ? b.starts_at.localeCompare(a.starts_at) : a.starts_at.localeCompare(b.starts_at),
            )
            .map((s) => (
              <Card key={s.id} title={s.title}>
                <Text>{staff ? data.clients.find(c => c.id === s.client_id)?.display_name ?? 'Client' : data.directory.find(i => i.id === s.coach_id)?.title ?? 'Instructor'}</Text>
                <Text>
                  {localDate(s.starts_at)}{s.ends_at ? ' – ' + new Date(s.ends_at).toLocaleTimeString() : ''} · {s.status}
                </Text>
                {data.payments
                  .filter((p) => p.appointment_id === s.id)
                  .map((p) => (
                    <Text key={p.id}>
                      {p.method} · {p.amount} {p.currency} · {p.payment_status}
                    </Text>
                  ))}
                {((staff && s.status === 'requested') || (!staff && s.status === 'proposed')) &&
                  !index && (
                    <>
                      {actions(s.id, 'accept', 'Accept')}
                      {actions(s.id, 'deny', 'Decline')}
                    </>
                  )}
                {staff && !index && <Action secondary title={proposing === s.id ? 'Close alternatives' : 'Propose another time'} onPress={() => propose(proposing === s.id ? '' : s.id)} />}
                {staff && proposing === s.id &&
                  !index &&
                  professional?.slots.map((a) => (
                    <Action
                      key={a.id}
                      secondary
                      title={'Propose ' + localDate(a.starts_at)}
                      onPress={() => work.run('propose', { id: s.id, slot: a.id })}
                    />
                  ))}
                {!staff &&
                  !index &&
                  s.status === 'booked' &&
                  actions(s.id, 'reschedule', 'Request a different time')}
                {!index && actions(s.id, 'cancel', 'Cancel appointment')}
                {s.rating && (
                  <Text>
                    {s.rating}/5 · {s.review}
                  </Text>
                )}
                {!staff && index === 1 && ['booked', 'completed'].includes(s.status) && (
                  <Form
                    title="Rate and review"
                    busy={work.busy}
                    fields={[
                      { key: 'rating', label: 'Rating', options: ['5', '4', '3', '2', '1'] },
                      { key: 'review', limit: 1000, label: 'Your review' },
                    ]}
                    onSave={(v) => work.run('review', { ...v, id: s.id })}
                  />
                )}
              </Card>
            ))}
        </Card>
      ))}
    </>
  );
}

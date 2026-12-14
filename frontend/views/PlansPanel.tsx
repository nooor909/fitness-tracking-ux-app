import { useState } from 'react';
import { View, Linking } from 'react-native';
import { Text } from './AppText';
import { PlanEditor } from './PlanEditor';
import { Card } from './WorkflowControls';
import { Action } from './EntryLayout';
import { catalogue } from '../services/planCatalog';
import { type Plan, type Workspace } from '../services/workspace';
import { Goals } from './ProgressPanel';
const items = (p: Plan) =>
  [...p.workout_items, ...p.nutrition_items].sort((a, b) => a.position - b.position);
export function PlanDetails({ plan }: { plan: Plan }) {
  const [opened, setOpened] = useState(false);
  return (
    <Card title={plan.title}>
      <Text>{plan.kind === 'diet' ? 'Nutrition plan' : 'Workout plan'}</Text>
      <Action
        secondary
        title={opened ? 'Close details' : 'View schedule and instructions'}
        onPress={() => setOpened(!opened)}
      />
      {opened &&
        items(plan).map((i) => (
          <View key={i.position}>
            <Text style={{ fontWeight: 'bold' }}>
              Week {Math.ceil(i.position / 7)} · Day {((i.position - 1) % 7) + 1} · {i.title}
            </Text>
            <Text>{i.instructions}</Text>
            {i.video_url && (
              <Action
                secondary
                title="Watch exercise demonstration"
                onPress={() => void Linking.openURL(i.video_url!)}
              />
            )}
          </View>
        ))}
      {opened && !items(plan).length && <Text>No instructions added yet.</Text>}
    </Card>
  );
}
export function PlansPanel({ work, staff = false, nutrition = false }: { work: Workspace; staff?: boolean; nutrition?: boolean }) {
  const editor = (plan?: Plan) => <PlanEditor work={work} nutrition={nutrition} plan={plan} />;
  return (
    <>
      {staff ? editor() : <Goals work={work} />}
      <Card title={staff ? 'Your assigned plans' : 'Assigned to you'}>
        {!work.data!.plans.length && <Text>No plans assigned yet.</Text>}
        {work.data!.plans.map((p) => (
          <View key={p.id}>
            {staff && <Text>{work.data?.clients.find(c => c.id === p.client_id)?.display_name} · {p.listed ? "Published" : "Private"}</Text>}
            <PlanDetails plan={p} />
            {staff && editor(p)}
          </View>
        ))}
      </Card>
      {!staff && (
        <Card title="Explore plans">
          {catalogue.map((p) => (
            <View key={p.id}>
              <PlanDetails plan={p} />
              <Action
                title="Add to my schedule"
                disabled={work.busy || work.data!.plans.some((existing) => existing.title === p.title)}
                onPress={() => work.run('adopt', { title: p.title, kind: p.kind, items: items(p) })}
              />
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

import { usePreferences, weightLabel } from '../services/preferences';
import { View } from 'react-native';
import { Text } from './AppText';
import { Action, colors } from './EntryLayout';
import { Form, Card } from './WorkflowControls';
import { localDate, type Workspace } from '../services/workspace';
export function LogForms({ work }: { work: Workspace }) {
  const { imperial } = usePreferences();
  return (
    <View style={{ gap: 8 }}>
      {['workout', 'meal'].map((kind) => (
        <Form
          key={kind}
          title={'Log ' + kind}
          busy={work.busy}
          fields={[
            { key: 'title', limit: 120, label: kind === 'meal' ? 'Meal name' : 'Workout name' },
            {
              key: 'amount',
              label: kind === 'meal' ? 'Calories (kcal)' : 'Duration (minutes)',
              numeric: true,
              min: kind === 'meal' ? 0 : 1,
              max: kind === 'meal' ? 20000 : 1440,
            },
            { key: 'notes', limit: 2000, label: 'Details', optional: true },
          ]}
          onSave={(v) =>
            work.run('log', {
              kind,
              title: v.title,
              notes: v.notes,
              [kind === 'meal' ? 'calories' : 'minutes']: Number(v.amount),
            })
          }
        />
      ))}
      <Form
        title="Record weight"
        busy={work.busy}
        fields={[
          {
            key: 'weight',
            precision: 2,
            min: imperial ? 22.05 : 10,
            max: imperial ? 1433 : 650,
            label: imperial ? 'Weight (lb)' : 'Weight (kg)',
            numeric: true,
          },
        ]}
        onSave={(v) =>
          work.run('weight', {
            weight: imperial
              ? Math.round((Number(v.weight) / 2.20462262) * 100) / 100
              : Number(v.weight),
          })
        }
      />
    </View>
  );
}
export function Goals({ work }: { work: Workspace }) {
  const data = work.data!;
  const editor = (goal?: (typeof data.goals)[number]) => (
    <Form
      title={goal ? 'Update goal' : 'Create goal'}
      busy={work.busy}
      fields={[
        { key: 'title', limit: 120, label: 'Goal', initial: goal?.title },
        {
          key: 'kind',
          label: 'Category',
          options: ['fitness', 'nutrition', 'habit'],
          initial: goal?.goal_type,
        },
        {
          key: 'target',
          min: 1,
          label: 'Target amount',
          numeric: true,
          initial: String(goal?.target ?? 1),
        },
        { key: 'due', label: 'Due date', calendar: 'date', optional: true, initial: goal?.due_on ?? '' },
        ...(goal
          ? [
              {
                key: 'progress',
                label: 'Amount achieved',
                numeric: true,
                initial: String(goal.progress),
              },
            ]
          : []),
      ]}
      onSave={(v) => work.run('goal', { ...v, id: goal?.id, due: v.due || null })}
    />
  );
  return (
    <Card title="Goals and milestones">
      {editor()}
      {data.goals.map((g) => (
        <Card key={g.id} title={g.title}>
          <Text>
            {g.completed_at ? '★ Goal achieved' : g.progress + ' / ' + (g.target ?? 1)}
            {g.due_on ? ' · Due ' + g.due_on : ''}
          </Text>
          {editor(g)}
          <Action
            secondary
            title="Delete goal"
            disabled={work.busy}
            onPress={() => work.run('removeGoal', { id: g.id })}
          />
        </Card>
      ))}
    </Card>
  );
}
export function Week({ work }: { work: Workspace }) {
  const dates = Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + i);
    return day;
  });
  return (
    <Card title="Last seven days">
      {dates.map((day) => {
        const rows = work.data!.entries.filter(
          (e) => new Date(e.created_at).toDateString() === day.toDateString(),
        );
        const minutes = rows.reduce((s, e) => s + (e.minutes ?? 0), 0),
          calories = rows.reduce((s, e) => s + (e.calories ?? 0), 0);
        return (
          <View key={day.toDateString()}>
            <Text>
              {day.toLocaleDateString(undefined, { weekday: 'short' })} · {minutes} min · {calories} kcal
            </Text>
            <View
              style={{ height: 5, width: Math.min(100, minutes) + '%', backgroundColor: colors.teal }}
            />
          </View>
        );
      })}
    </Card>
  );
}
export function ProgressPanel({ work }: { work: Workspace }) {
  const { imperial } = usePreferences();
  return (
    <>
      <LogForms work={work} />
      <Week work={work} />
      <Goals work={work} />
      <Card title="Activity history">
        {work.data!.entries.map((e) => (
          <Text key={e.id}>
            {localDate(e.created_at)} · {e.title} · {e.kind}
            {e.minutes != null ? ' · ' + e.minutes + ' min' : ''}
            {e.calories != null ? ' · ' + e.calories + ' kcal' : ''}
            {e.notes ? ' · ' + e.notes : ''}
          </Text>
        ))}
      </Card>
      <Card title="Body measurements">
        {work.data!.measurements.map((m) => (
          <Text key={m.id}>
            {localDate(m.measured_at)} · {weightLabel(m.weight_kg, imperial)} · BMI {m.bmi}
          </Text>
        ))}
      </Card>
    </>
  );
}

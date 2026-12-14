import { DateField, dayKey } from './DateField';
import { validateInput, type Input } from '../services/formValidation';
import { usePreferences } from '../services/preferences';
import { useState } from 'react';
import { View } from 'react-native';
import { Action, Field, colors } from './EntryLayout';
import { Text } from './AppText';
import { Choices } from '../pages/client/ClientOnboarding';
export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  const { contrast } = usePreferences();
  return (
    <View
      style={{
        borderWidth: contrast ? 2 : 1,
        borderColor: contrast ? colors.ink : colors.ridge,
        backgroundColor: contrast ? '#000' : colors.mist,
        padding: 13,
        gap: 10,
        borderRadius: 16,
        marginVertical: 5,
      }}
    >
      <Text accessibilityRole="header" style={{ fontSize: 19, fontWeight: '700', color: colors.teal }}>
        {title}
      </Text>
      {children}
    </View>
  );
}
export function Form({
  title,
  fields,
  onSave,
  busy,
}: {
  title: string;
  fields: Input[];
  onSave: (v: Record<string, string>) => Promise<boolean>;
  busy: boolean;
}) {
  const initial = () =>
    Object.fromEntries(fields.map((f) => [f.key, f.initial ?? f.options?.[0] ?? '']));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [expanded, expand] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const today = dayKey(new Date());
  function issue(field: Input) {
    return validateInput(field, values[field.key]?.trim() ?? '', values, today);
  }
  if (!expanded)
    return (
      <Action
        title={title}
        secondary
        onPress={() => {
          setSubmitted(false);
          setValues(initial());
          expand(true);
        }}
      />
    );
  return (
    <Card title={title}>
      {fields.map((f) => {
        const value = values[f.key] ?? '';
        const change = (v: string) => setValues((current) => ({ ...current, [f.key]: v }));
        const label = f.label + (f.optional ? ' (optional)' : '');
        const error = (submitted || value.length > 0) && issue(f);
        return (
          <View key={f.key} style={{ gap: 6 }}>
            {f.calendar ? (
              <DateField
                label={label}
                minimum={f.key === 'end' && values.start ? values.start : today}
                timed={f.calendar === 'datetime'}
                optional={!!f.optional}
                value={value}
                onChange={change}
              />
            ) : f.options ? (
              <>
                <Text>{label}</Text>
                <Choices options={f.options} value={value} onChange={change} />
              </>
            ) : (
              <Field
                label={label}
                multiline={f.multiline}
                autoCapitalize={f.key === 'email' ? 'none' : 'sentences'}
                keyboardType={
                  f.numeric
                    ? f.precision
                      ? 'decimal-pad'
                      : 'number-pad'
                    : f.key === 'email'
                      ? 'email-address'
                      : 'default'
                }
                value={value}
                onChangeText={change}
              />
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 15 }}>
                {error}
              </Text>
            )}
          </View>
        );
      })}
      <Action
        title={busy ? 'Saving…' : 'Save'}
        disabled={busy}
        onPress={async () => {
          setSubmitted(true);
          if (fields.some(issue)) return;
          const cleaned = Object.fromEntries(
            fields.map((f) => {
              const value = values[f.key]?.trim() ?? '';
              return [f.key, f.numeric ? value.replace(',', '.') : value];
            }),
          );
          if (await onSave(cleaned)) expand(false);
        }}
      />
      <Action title="Back" secondary disabled={busy} onPress={() => expand(false)} />
    </Card>
  );
}

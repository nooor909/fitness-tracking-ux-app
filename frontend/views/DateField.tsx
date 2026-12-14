import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { Action, colors, Field, s } from './EntryLayout';

const pad = (n: number) => String(n).padStart(2, '0');
export function dayKey(date: Date) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

type Props = {
  label: string;
  value: string;
  minimum: string;
  timed: boolean;
  optional: boolean;
  onChange: (value: string) => void;
};

export function DateField({ label, value, minimum, timed, optional, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(new Date());
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const year = month.getFullYear();
  const index = month.getMonth();
  const offset = (new Date(year, index, 1).getDay() + 6) % 7;
  const count = new Date(year, index + 1, 0).getDate();
  const earliest = minimum.slice(0, 10);
  const previousDisabled = dayKey(month).slice(0, 7) <= earliest.slice(0, 7);
  const selection = timed ? day + 'T' + time : day;
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const chosen = new Date(selection);
  const matchesClock =
    !timed ||
    (dayKey(chosen) === day && pad(chosen.getHours()) + ':' + pad(chosen.getMinutes()) === time);
  const valid =
    matchesClock &&
    day >= earliest &&
    (!timed || (validTime && selection > minimum && new Date(selection).getTime() > Date.now()));
  function show() {
    const fallback = dayKey(new Date());
    const selected = value.slice(0, 10) >= earliest ? value.slice(0, 10) : fallback > earliest ? fallback : earliest;
    setDay(selected);
    setMonth(new Date(selected + 'T12:00'));
    setTime(value.slice(11) || '');
    setOpen(true);
  }
  function commit(next: string) {
    onChange(next);
    setOpen(false);
  }
  const display =
    value &&
    new Date(timed ? value : value + 'T12:00').toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ', ' + (value || 'Choose date')}
        onPress={show}
        style={({ pressed }) => [s.field, pressed && styles.active]}
      >
        <Text style={s.label}>{label}</Text>
        <View style={[styles.row, { minHeight: 44 }]}>
          <Ionicons name="calendar-outline" size={21} color={colors.teal} />
          <Text style={{ flex: 1, marginHorizontal: 10 }}>
            {display
              ? display + (timed ? ' · ' + value.slice(11) : '')
              : timed
                ? 'Choose date and time'
                : 'Choose date'}
          </Text>
          <Ionicons name="chevron-down" size={18} color={colors.teal} />
        </View>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            style={styles.dialog}
            contentContainerStyle={{ padding: 14, gap: 10 }}
          >
            <View style={styles.row}>
              <Text style={{ fontWeight: '700' }}>{label}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close calendar"
                onPress={() => setOpen(false)}
                style={styles.arrow}
              >
                <Ionicons name="close" size={23} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                disabled={previousDisabled}
                style={styles.arrow}
                onPress={() => setMonth(new Date(year, index - 1, 1))}
              >
                <Ionicons
                  name="chevron-back"
                  size={22}
                  color={previousDisabled ? colors.ridge : colors.teal}
                />
              </Pressable>
              <Text style={{ fontWeight: '700' }}>
                {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                style={styles.arrow}
                onPress={() => setMonth(new Date(year, index + 1, 1))}
              >
                <Ionicons name="chevron-forward" size={22} color={colors.teal} />
              </Pressable>
            </View>
            <View style={styles.row}>
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                <Text
                  key={d}
                  style={{ flex: 1, textAlign: 'center', fontSize: 13, color: colors.muted }}
                >
                  {d}
                </Text>
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: offset + count }, (_, i) => {
                const n = i - offset + 1;
                if (n < 1) return <View key={i} style={styles.cell} />;
                const key = dayKey(new Date(year, index, n, 12));
                const disabled = key < earliest,
                  selected = day === key;
                return (
                  <Pressable
                    key={i}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={key}
                    accessibilityState={{ disabled, selected }}
                    onPress={() => setDay(key)}
                    style={({ pressed }) => [
                      styles.cell,
                      key === dayKey(new Date()) && styles.active,
                      selected && { backgroundColor: colors.teal },
                      pressed && { opacity: 0.65 },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? colors.sky : disabled ? '#626C82' : colors.ink,
                        fontWeight: selected ? '700' : '400',
                      }}
                    >
                      {n}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {timed && (
              <Field
                label="Local time (24-hour)"
                placeholder="14:30"
                keyboardType="number-pad"
                value={time}
                maxLength={5}
                onChangeText={(raw) => {
                  const digits = raw.replace(/\D/g, '').slice(0, 4);
                  setTime(digits.length > 2 ? digits.slice(0, 2) + ':' + digits.slice(2) : digits);
                }}
              />
            )}
            {timed && !valid && (
              <Text style={{ color: colors.error }}>
                {!validTime
                  ? 'Enter a time from 00:00 to 23:59.'
                  : 'Choose a future time. The end must follow the start.'}
              </Text>
            )}
            <Action
              title={timed ? 'Set date and time' : 'Set due date'}
              disabled={!valid}
              onPress={() => commit(selection)}
            />
            {optional && value && <Action secondary title="Clear date" onPress={() => commit('')} />}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,4,12,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  dialog: {
    width: '100%',
    maxWidth: 390,
    maxHeight: '90%',
    flexGrow: 0,
    backgroundColor: colors.mist,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.lake,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cell: {
    width: '14.2857%',
    minHeight: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.sky,
  },
  active: { borderColor: colors.teal, borderWidth: 1 },
});

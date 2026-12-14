import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, heading } from './AppText';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

export const colors = {
  sky: '#080D19',
  mist: '#121A2C',
  panel: '#182338',
  ridge: '#364862',
  lake: '#A691FF',
  teal: '#54F6CF',
  ink: '#F3F7FF',
  ice: '#123B3D',
  muted: '#B0BFD5',
  error: '#FF99AD',
};

export function EntryLayout({
  title,
  children,
  step,
}: {
  title: string;
  children: ReactNode;
  step?: number;
}) {
  return (
    <View style={s.page}>
      <Text accessibilityRole="header" style={s.title}>
        {title}
      </Text>
      {step && (
        <View style={{ gap: 8 }}>
          <Text style={[s.label, { color: colors.ink }]}>Profile setup · {step} of 3</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3].map((i) => (
              <View
                key={i}
                style={{
                  height: 4,
                  flex: 1,
                  borderRadius: 2,
                  backgroundColor: i <= step ? colors.teal : colors.ridge,
                }}
              />
            ))}
          </View>
        </View>
      )}
      <View style={s.stack}>{children}</View>
    </View>
  );
}

export function Action({
  title,
  onPress,
  secondary,
  disabled,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && s.secondary,
        !disabled && !secondary && s.glow,
        (pressed || disabled) && { opacity: 0.65 },
      ]}
    >
      <Text style={[s.buttonText, secondary && { color: colors.teal }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, secureTextEntry, ...props }: TextInputProps & { label: string }) {
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, focus] = useState(false);
  const [visible, show] = useState(false);
  const numeric = ['number-pad', 'decimal-pad', 'numeric'].includes(props.keyboardType ?? '');
  const icon = secureTextEntry
    ? 'lock-closed-outline'
    : numeric
      ? 'keypad-outline'
      : props.keyboardType === 'email-address'
        ? 'mail-outline'
        : 'pencil-outline';
  return (
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      style={[s.field, focused && s.glow]}
    >
      <Text style={s.label}>{label}</Text>
      <View style={s.inputRow}>
        <Ionicons name={icon} size={19} color={focused ? colors.teal : colors.lake} />
        <TextInput
          ref={input}
          placeholder={numeric ? 'Enter a number' : 'Enter text'}
          {...props}
          accessibilityLabel={label}
          secureTextEntry={secureTextEntry && !visible}
          selectionColor={colors.teal}
          placeholderTextColor={colors.muted}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          style={[s.input, props.multiline && { minHeight: 100, textAlignVertical: 'top' }]}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
            style={s.show}
            onPress={() => show(!visible)}
          >
            <Text style={s.link}>{visible ? 'Hide' : 'Show'}</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
}

export function Notice({ children }: { children: string }) {
  return children ? (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>
      {children}
    </Text>
  ) : null;
}

export function WelcomeArt() {
  return (
    <View style={s.hero}>
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}
      >
        <View style={s.sun} />
        <View style={s.farHill} />
        <View style={s.nearHill} />
      </View>
      <View style={s.caption}>
        <Text style={s.heroTitle}>Your fitness plan</Text>
        <Text style={{ color: colors.muted, fontSize: 15 }}>
          Training, meals and coaching in one place.
        </Text>
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  page: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 430,
    paddingHorizontal: 20,
    paddingTop: 36,
    paddingBottom: 42,
    gap: 12,
  },
  title: { ...heading, color: colors.ink },
  stack: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.ridge,
    padding: 16,
    backgroundColor: colors.mist,
    gap: 16,
    marginTop: 12,
  },
  hero: {
    width: '100%',
    aspectRatio: 1.65,
    backgroundColor: colors.sky,
    borderRadius: 26,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    marginBottom: 6,
  },
  sun: {
    position: 'absolute',
    right: '14%',
    top: '10%',
    width: '24%',
    aspectRatio: 1,
    borderRadius: 300,
    backgroundColor: colors.teal,
    shadowColor: colors.teal,
    shadowOpacity: 0.8,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
  },
  farHill: {
    position: 'absolute',
    top: '33%',
    left: '-22%',
    width: '160%',
    height: '95%',
    borderRadius: 180,
    transform: [{ rotate: '-19deg' }],
    backgroundColor: colors.ridge,
  },
  nearHill: {
    position: 'absolute',
    top: '56%',
    left: '-30%',
    width: '160%',
    height: '85%',
    borderRadius: 160,
    transform: [{ rotate: '14deg' }],
    backgroundColor: colors.lake,
  },
  caption: { padding: 16, gap: 3, backgroundColor: colors.panel },
  heroTitle: { fontSize: 27, fontWeight: '700', color: colors.ink, letterSpacing: -0.6 },
  glow: {
    borderColor: colors.teal,
    shadowColor: colors.teal,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    minHeight: 50,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 16,
  },
  secondary: { borderWidth: 1, borderColor: '#398C83', backgroundColor: colors.ice },
  buttonText: { textAlign: 'center', fontWeight: '700', fontSize: 17, color: colors.sky },
  label: { fontSize: 15, fontWeight: '700', color: colors.ink },
  body: { fontSize: 17, lineHeight: 25, color: colors.muted },
  field: {
    backgroundColor: colors.sky,
    borderRadius: 14,
    paddingHorizontal: 15,
    paddingTop: 13,
    paddingBottom: 4,
    borderWidth: 1.5,
    borderColor: '#7669AE',
  },
  inputRow: { gap: 10, flexDirection: 'row', alignItems: 'center' },
  input: {
    fontFamily: 'Lato',
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    fontSize: 17,
    color: colors.ink,
    paddingVertical: 5,
  },
  show: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  link: { color: colors.teal, fontWeight: '700', fontSize: 15 },
  notice: {
    fontSize: 15,
    lineHeight: 21,
    backgroundColor: colors.panel,
    color: colors.ink,
    borderLeftWidth: 3,
    borderLeftColor: colors.lake,
    borderRadius: 10,
    padding: 12,
  },
});

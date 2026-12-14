import { Preferences } from './frontend/services/preferences';
import { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { parseEmailLink, supabase, type EmailLink } from './frontend/auth/supabase';
import { AuthView } from './frontend/views/AuthView';
import { Action, colors, EntryLayout, s } from './frontend/views/EntryLayout';
import { Dashboard } from './frontend/navigation/Dashboard';
import type { AccountPage } from './frontend/pages/shared/AccountCenter';

import { useFonts, BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { Lato_400Regular } from '@expo-google-fonts/lato';

export default function App() {
  const [fontsReady, fontError] = useFonts({ BebasNeue: BebasNeue_400Regular, Lato: Lato_400Regular });
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [showLogin, setShowLogin] = useState(false);
  const [link, setLink] = useState<EmailLink | null>(null);
  const [account, setAccount] = useState<{ page: AccountPage; key: number } | null>(null);
  const [shortcutHint, setShortcutHint] = useState('');

  useEffect(() => {
    function receive(url?: string | null) {
      const incoming = parseEmailLink(url ?? null);
      if (incoming) {
        setLink(incoming);
        if (Platform.OS === 'web') window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
    const subscription = supabase?.auth.onAuthStateChange((event, next) => {
      setSession(next);
      setReady(true);
      if (next) setShortcutHint('');
      if (event === 'SIGNED_OUT') {
        setAccount(null);
        setShowLogin(true);
      }
    });
    if (Platform.OS === 'web') receive(window.location.href);
    else Linking.getInitialURL().then(receive).catch(() => {});
    const listener = Linking.addEventListener('url', event => receive(event.url));
    return () => { subscription?.data.subscription.unsubscribe(); listener.remove(); };
  }, []);

  const role = session?.user.app_metadata?.app_role || 'client';
  if (!fontsReady && !fontError) return null;
  const canOpenAccount = ready && !!session && !link && role === 'client';
  const Container = ready && session && !link ? View : ScrollView;
  const prefs=session?.user.user_metadata ?? {};
  function openAccount(page: AccountPage) {
    if (!canOpenAccount) {
      setShortcutHint(!ready ? 'Your account is still loading.' : 'Sign in with your client account to open ' + page.toLowerCase() + '.');
      return;
    }
    setAccount(previous => ({ page, key: (previous?.key ?? 0) + 1 }));
  }
  return <Preferences.Provider value={{large:prefs.large_text===true,contrast:prefs.theme==='High contrast',imperial:prefs.units==='Imperial'}}><SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: colors.sky }}>
    <StatusBar style="light" />
    <View style={header.shell}>
      <View accessible accessibilityLabel="Peak Fit Track" style={header.brand}>
        <Image accessible={false} source={require('./assets/peak-fit-track.png')} resizeMode="contain" style={header.logo} />
        <Text style={header.wordmark}>Peak Fit Track</Text>
      </View>
      <View style={header.actions}>
        {role==='client' && (['Notifications', 'Profile'] as const).map(page => (
          <Pressable key={page} accessibilityRole="button" accessibilityLabel={page}
            accessibilityState={{ selected: account?.page === page && canOpenAccount }}
            onPress={() => openAccount(page)} style={({ pressed }) => [
              header.button, account?.page === page && canOpenAccount && header.active, pressed && header.pressed,
            ]}>
            <Ionicons size={22} color={colors.teal} name={page === 'Profile' ? 'person-outline' : 'notifications-outline'} />
          </Pressable>
        ))}
      </View>
    </View>
    {!canOpenAccount && !!shortcutHint && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={header.hint}>{shortcutHint}</Text>}
    <Container style={{flex: 1}} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
      {!ready ? <EntryLayout title="Opening your account"><Text style={s.body}>Checking your session…</Text></EntryLayout>
        : link || !session ? <AuthView key={link?.token ?? String(showLogin)} link={link} initialLogin={showLogin}
          onLinkDone={login => { setShowLogin(!!login); setLink(null); }} />
        : <View style={{ flex: 1, width: '100%', alignSelf: 'center', maxWidth: 760 }}>
          <Dashboard key={session.user.id} session={session} account={account}
            onProfile={() => openAccount('Profile')} onCloseAccount={() => setAccount(null)} /></View>}
    </Container>
  </SafeAreaView></SafeAreaProvider></Preferences.Provider>;
}

const header = StyleSheet.create({
  shell: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 4, gap: 8 },
  brand: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  logo: { width: 48, height: 48, tintColor: colors.teal },
  wordmark: { flexShrink: 1, fontFamily: 'BebasNeue', fontSize: 24, color: colors.ink },
  actions: { flexDirection: 'row', gap: 6 },
  button: { borderWidth:1,borderColor:colors.ridge,width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mist },
  active: { borderWidth: 2, borderColor: colors.teal },
  pressed: { opacity: 0.7 },
  hint: { alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 6, color: colors.ink, fontFamily: 'Lato', fontSize: 15 },
});



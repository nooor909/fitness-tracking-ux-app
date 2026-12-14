import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, heading } from '../views/AppText';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';

import { colors } from '../views/EntryLayout';
import type { ClientProfile } from '../pages/client/ClientOnboarding';
export type DashboardProps = { token: string; profile: { id: string; email: string; role: string; clientProfile?: ClientProfile | null } };
export type StaffProps = DashboardProps & { session: Session };
type Page = { name: string; content: ReactNode };

export function RolePages({ pages, profile, onProfile, selectedPage, onSelect, overlay, overlayPage }: {
  pages: Page[];
  profile: DashboardProps['profile'];
  onProfile?: () => void;
  selectedPage?: string;
  onSelect?: (page:string) => void;
  overlay?: ReactNode;
  overlayPage?: string;
}) {
  const [localPage, setPage] = useState(pages[0].name);
  const selected = selectedPage ?? localPage;
  const select = onSelect ?? setPage;
  const tabs = profile.role !== 'client' ? pages : [...pages, { name: 'Profile', content: null }];
  const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
    'Audit log': 'list-outline', Accounts: 'people-outline', 'Payment reports': 'wallet-outline',
    'My clients': 'people-outline', Home: 'home-outline', Tracking: 'stats-chart-outline', Sessions: 'calendar-outline',
    Plans: 'book-outline', Profile: 'person-outline',
  };
  return <View style={{ flex: 1, backgroundColor: colors.sky }}>
    <ScrollView style={{ display: overlay ? 'none' : 'flex' }} automaticallyAdjustKeyboardInsets key={selected} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 16 }}>
      {selected !== 'Profile' && <Text accessibilityRole="header" style={[heading, { color: colors.ink }]}>{selected === 'Plans' && profile.role === 'client' ? 'Workout & diet plans' : selected}</Text>}
      <View style={{ gap:12 }}>{tabs.find(page => page.name === selected)?.content}</View>
    </ScrollView>
    {overlay}
    <View style={{ position: 'absolute', left: 20, right: 20, bottom: 12, flexDirection: 'row', justifyContent: 'space-around', borderRadius: 32, padding: 6, backgroundColor: colors.mist, borderWidth: 1, borderColor: colors.ridge, elevation: 4 }}>
      {tabs.map(page => {
        const active = page.name === (overlayPage ?? selected);
        return <Pressable key={page.name} accessibilityRole="tab" accessibilityLabel={page.name} accessibilityState={{ selected: active }}
          onPress={page.name === 'Profile' && onProfile ? onProfile : () => select(page.name)}
          style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.teal : 'transparent' }}>
          <Ionicons name={icons[page.name] || 'grid-outline'} size={23} color={active ? colors.sky : colors.muted} />
        </Pressable>;
      })}
    </View>
  </View>;
}


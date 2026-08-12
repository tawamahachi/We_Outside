import { Tabs } from 'expo-router';
import { Home, Map, Sparkles, User } from 'lucide-react-native'; // + MessageSquare when concierge returns
import { Platform, useWindowDimensions } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { sans, DESKTOP_BREAKPOINT } from '@/lib/design';

const TERRACOTTA = '#C96E3F';
const WARM_GRAY = '#9E8F82';
const TAB_MAX_W = 540;

export default function TabLayout() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= DESKTOP_BREAKPOINT;
  const tabMarginH = isDesktop ? Math.max(16, (width - TAB_MAX_W) / 2) : 16;

  const renderIcon =
    (Icon: typeof Home) =>
    ({ focused }: { focused: boolean }) => (
      <Icon
        color={focused ? TERRACOTTA : WARM_GRAY}
        size={22}
        strokeWidth={focused ? 2.2 : 1.7}
      />
    );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderRadius: 28,
          marginHorizontal: tabMarginH,
          marginBottom: Platform.OS === 'ios' ? 24 : 16,
          height: 68,
          position: 'absolute',
          borderTopWidth: 0,
          shadowColor: '#6b4a24',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.18,
          shadowRadius: 24,
          elevation: 14,
        },
        tabBarActiveTintColor: TERRACOTTA,
        tabBarInactiveTintColor: WARM_GRAY,
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontFamily: sans,
          fontWeight: '500',
          letterSpacing: 0.2,
          marginTop: 1,
        },
        tabBarItemStyle: {
          paddingVertical: 6,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: renderIcon(Home) }} />
      <Tabs.Screen name="map" options={{ title: 'Map', tabBarIcon: renderIcon(Map) }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: renderIcon(Sparkles) }} />
      {/* ponytail: concierge hidden — route still exists, just off the tab bar.
          Restore: <Tabs.Screen name="concierge" options={{ title: 'Concierge', tabBarIcon: renderIcon(MessageSquare) }} /> */}
      <Tabs.Screen name="concierge" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ title: 'You', tabBarIcon: renderIcon(User) }} />
      <Tabs.Screen name="add-location" options={{ href: null }} />
    </Tabs>
  );
}

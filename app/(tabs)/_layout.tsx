import { Tabs } from 'expo-router';
import { Compass, User, Map } from 'lucide-react-native';
import { Platform, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function TabLayout() {
  const { colors } = useTheme();

  const renderIcon = (Icon: typeof Compass) => ({ color, focused }: { color: string; focused: boolean }) => (
    <View
      style={{
        borderWidth: 1.5,
        borderColor: focused ? colors.textPrimary : colors.border,
        borderRadius: 6,
        padding: 7,
        backgroundColor: focused ? colors.accent : 'transparent',
        // Solid offset block shadow on the active pill
        shadowColor: colors.hardShadow,
        shadowOffset: { width: focused ? 2 : 0, height: focused ? 2 : 0 },
        shadowOpacity: focused ? 1 : 0,
        shadowRadius: 0,
      }}
    >
      <Icon color={focused ? colors.background : color} size={18} />
    </View>
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 2,
          borderTopColor: colors.textPrimary,
          height: 72,
          paddingBottom: 10,
          paddingTop: 10,
          // Lifted block shadow
          shadowColor: colors.hardShadow,
          shadowOffset: { width: 0, height: -3 },
          shadowOpacity: 0.5,
          shadowRadius: 0,
          elevation: 12,
        },
        tabBarActiveTintColor: colors.textPrimary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: {
          fontSize: 9,
          fontWeight: '700',
          fontFamily: mono,
          letterSpacing: 2,
          textTransform: 'uppercase',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'DISCOVER', tabBarIcon: renderIcon(Compass) }}
      />
      <Tabs.Screen
        name="map"
        options={{ title: 'MAP', tabBarIcon: renderIcon(Map) }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'PROFILE', tabBarIcon: renderIcon(User) }}
      />
      <Tabs.Screen name="add-location" options={{ href: null }} />
    </Tabs>
  );
}

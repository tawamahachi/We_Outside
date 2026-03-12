import { Tabs } from 'expo-router';
import { Compass, User, Map } from 'lucide-react-native';
import { Platform, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 70,
          paddingBottom: 10,
          paddingTop: 8,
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
        options={{
          title: 'DISCOVER',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ borderWidth: 1, borderColor: focused ? colors.primary : colors.border, padding: 6, backgroundColor: focused ? colors.primary : colors.background }}>
              <Compass color={focused ? colors.background : color} size={18} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'MAP',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ borderWidth: 1, borderColor: focused ? colors.primary : colors.border, padding: 6, backgroundColor: focused ? colors.primary : colors.background }}>
              <Map color={focused ? colors.background : color} size={18} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'PROFILE',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ borderWidth: 1, borderColor: focused ? colors.primary : colors.border, padding: 6, backgroundColor: focused ? colors.primary : colors.background }}>
              <User color={focused ? colors.background : color} size={18} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="add-location"
        options={{ href: null }}
      />
    </Tabs>
  );
}

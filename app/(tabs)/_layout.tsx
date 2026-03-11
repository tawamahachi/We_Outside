import { Tabs } from 'expo-router';
import { Compass, User, Map } from 'lucide-react-native';
import { Platform, View } from 'react-native';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#000000',
          borderTopColor: '#FFFFFF',
          borderTopWidth: 1,
          height: 70,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarActiveTintColor: '#FFFFFF',
        tabBarInactiveTintColor: '#666666',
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
            <View style={{ borderWidth: 1, borderColor: focused ? '#FFF' : '#333', padding: 6, backgroundColor: focused ? '#FFF' : '#000' }}>
              <Compass color={focused ? '#000' : color} size={18} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'MAP',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ borderWidth: 1, borderColor: focused ? '#FFF' : '#333', padding: 6, backgroundColor: focused ? '#FFF' : '#000' }}>
              <Map color={focused ? '#000' : color} size={18} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'PROFILE',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ borderWidth: 1, borderColor: focused ? '#FFF' : '#333', padding: 6, backgroundColor: focused ? '#FFF' : '#000' }}>
              <User color={focused ? '#000' : color} size={18} />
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

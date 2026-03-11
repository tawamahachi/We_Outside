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
          backgroundColor: '#F4F1EA',
          borderTopColor: '#D2C9B3',
          borderTopWidth: 1,
          height: 70,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarActiveTintColor: '#3D3830',
        tabBarInactiveTintColor: '#7A756B',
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
            <View style={{ borderWidth: 1, borderColor: focused ? '#8BA390' : '#D2C9B3', padding: 6, backgroundColor: focused ? '#8BA390' : '#F4F1EA' }}>
              <Compass color={focused ? '#F4F1EA' : color} size={18} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'MAP',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ borderWidth: 1, borderColor: focused ? '#8BA390' : '#D2C9B3', padding: 6, backgroundColor: focused ? '#8BA390' : '#F4F1EA' }}>
              <Map color={focused ? '#F4F1EA' : color} size={18} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'PROFILE',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ borderWidth: 1, borderColor: focused ? '#8BA390' : '#D2C9B3', padding: 6, backgroundColor: focused ? '#8BA390' : '#F4F1EA' }}>
              <User color={focused ? '#F4F1EA' : color} size={18} />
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

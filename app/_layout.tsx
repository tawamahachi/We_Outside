import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import "../global.css";

export default function RootLayout() {
  return (
    <View className="flex-1 bg-background-dark">
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#112217' },
          animation: 'slide_from_right',
        }}
      />
    </View>
  );
}

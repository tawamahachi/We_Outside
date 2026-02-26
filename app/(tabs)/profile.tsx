import { View, Text, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Settings, MapPin, Zap, Wallet, TrendingUp, Brain, QrCode, Car, LogIn } from 'lucide-react-native';
import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import Svg, { Polygon, Circle, Line, G } from 'react-native-svg';

export default function ProfileScreen() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const loadUser = async () => {
      const stored = await AsyncStorage.getItem('vibe_user');
      if (stored) setUser(JSON.parse(stored));
    };
    loadUser();
  }, []);

  const handleLogout = async () => {
    setUser(null);
    await AsyncStorage.removeItem('vibe_user');
  };

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 pt-14 pb-4">
        <Pressable onPress={() => router.back()} className="w-10 h-10 items-center justify-center rounded-full">
          <ArrowLeft size={24} color="#ffffff" />
        </Pressable>
        <Text className="text-white text-lg font-bold flex-1 text-center">My Vibe Profile</Text>
        <Pressable className="w-10 h-10 items-center justify-center rounded-full">
          <Settings size={24} color="#ffffff" />
        </Pressable>
      </View>

      <View className="px-4 gap-6">
        {/* Profile Section */}
        {user ? (
          <View className="items-center gap-4">
            <View className="relative">
              <Image
                source={{ uri: user.picture || 'https://picsum.photos/seed/avatar/200/200' }}
                style={{ width: 112, height: 112, borderRadius: 56 }}
                contentFit="cover"
              />
            </View>
            <View className="items-center">
              <Text className="text-2xl font-bold text-white">{user.name || 'Tinashe M.'}</Text>
              <View className="flex-row items-center gap-2 mt-1">
                <MapPin size={14} color="#13ec5b" />
                <Text className="text-sm text-slate-400">Harare, Zimbabwe</Text>
              </View>
              <View className="mt-3 flex-row items-center gap-2 px-4 py-1.5 rounded-full bg-surface-dark border border-primary/20">
                <Zap size={14} color="#13ec5b" />
                <Text className="text-sm font-bold text-primary">LEVEL 5: LOCAL LEGEND</Text>
              </View>
              <Pressable onPress={handleLogout} className="mt-4">
                <Text className="text-xs text-slate-500">Log Out</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View className="items-center justify-center py-12 gap-6 bg-surface-dark rounded-2xl border border-white/5">
            <View className="w-20 h-20 rounded-full bg-primary/10 items-center justify-center">
              <LogIn size={40} color="#13ec5b" />
            </View>
            <View className="items-center px-6">
              <Text className="text-xl font-bold text-white mb-2">Join Harare Vibe</Text>
              <Text className="text-sm text-slate-400 mb-6 text-center">Sign in to track your budget, save your favorite spots, and earn rewards.</Text>
            </View>
          </View>
        )}

        {/* Financial Health Card */}
        <View className="rounded-2xl bg-surface-dark p-5 border border-white/5 overflow-hidden">
          <View className="flex-row justify-between items-start mb-4">
            <View className="flex-row items-center gap-2">
              <View className="p-2 rounded-lg bg-primary/20">
                <Wallet size={20} color="#13ec5b" />
              </View>
              <Text className="text-base font-bold text-white">Financial Health</Text>
            </View>
          </View>
          <View className="mb-6">
            <Text className="text-sm text-slate-400 mb-1">Total Saved This Month</Text>
            <View className="flex-row items-baseline gap-2">
              <Text className="text-4xl font-extrabold text-white">$145.00</Text>
              <View className="flex-row items-center gap-1 bg-primary/10 px-2 py-0.5 rounded">
                <TrendingUp size={12} color="#13ec5b" />
                <Text className="text-sm font-bold text-primary">+12%</Text>
              </View>
            </View>
          </View>
          <View className="gap-2 mb-6">
            <View className="flex-row justify-between">
              <Text className="text-sm text-slate-300">Monthly Dining Goal</Text>
              <Text className="text-sm text-slate-300">$145 <Text className="text-slate-500">of $180</Text></Text>
            </View>
            <View className="h-3 bg-black/40 rounded-full overflow-hidden">
              <View className="h-full bg-primary rounded-full" style={{ width: '80%' }} />
            </View>
          </View>
          <View className="flex-row gap-3">
            <View className="flex-1 bg-black/20 rounded-xl p-3 border border-white/5">
              <Text className="text-xs text-slate-400 mb-1">Avg Meal Spend</Text>
              <Text className="text-lg font-bold text-white">$12.50</Text>
            </View>
            <View className="flex-1 bg-black/20 rounded-xl p-3 border border-white/5">
              <Text className="text-xs text-slate-400 mb-1">Deals Used</Text>
              <Text className="text-lg font-bold text-white">8 <Text className="text-xs font-normal text-slate-400">Coupons</Text></Text>
            </View>
          </View>
        </View>

        {/* Vibe Portfolio (Radar Chart) */}
        <View className="rounded-2xl bg-surface-dark p-6 border border-white/5">
          <View className="flex-row items-center justify-between mb-6">
            <View className="flex-row items-center gap-2">
              <View className="p-2 rounded-lg bg-purple-500/20">
                <Brain size={20} color="#a855f6" />
              </View>
              <Text className="text-base font-bold text-white">Vibe Portfolio</Text>
            </View>
            <Text className="text-xs text-slate-400">Based on last 30 visits</Text>
          </View>
          <View className="items-center py-4">
            <Svg width={200} height={200} viewBox="0 0 200 200">
              <G opacity={0.3}>
                <Polygon points="100,20 176,75 147,164 53,164 24,75" fill="none" stroke="#92c9a4" />
                <Polygon points="100,60 138,87.5 123.5,132 76.5,132 62,87.5" fill="none" stroke="#92c9a4" />
                <Polygon points="100,80 119,93.75 111.75,116 88.25,116 81,93.75" fill="none" stroke="#92c9a4" />
                <Line x1="100" y1="100" x2="100" y2="20" stroke="#92c9a4" strokeDasharray="2,2" />
                <Line x1="100" y1="100" x2="176" y2="75" stroke="#92c9a4" strokeDasharray="2,2" />
                <Line x1="100" y1="100" x2="147" y2="164" stroke="#92c9a4" strokeDasharray="2,2" />
                <Line x1="100" y1="100" x2="53" y2="164" stroke="#92c9a4" strokeDasharray="2,2" />
                <Line x1="100" y1="100" x2="24" y2="75" stroke="#92c9a4" strokeDasharray="2,2" />
              </G>
              <Polygon points="100,30 150,83 135,148 65,148 30,77" fill="rgba(19, 236, 91, 0.2)" stroke="#13ec5b" strokeWidth="2" />
              <Circle cx="100" cy="30" r="3" fill="#13ec5b" />
              <Circle cx="150" cy="83" r="3" fill="#13ec5b" />
              <Circle cx="135" cy="148" r="3" fill="#13ec5b" />
              <Circle cx="65" cy="148" r="3" fill="#13ec5b" />
              <Circle cx="30" cy="77" r="3" fill="#13ec5b" />
            </Svg>
          </View>
        </View>

        {/* Quick Actions */}
        <View className="flex-row gap-4">
          <Pressable
            onPress={() => router.push('/scan/capture')}
            className="flex-1 items-center justify-center gap-2 bg-surface-dark p-4 rounded-2xl border border-white/5"
          >
            <View className="w-10 h-10 rounded-full bg-primary/10 items-center justify-center">
              <QrCode size={20} color="#13ec5b" />
            </View>
            <Text className="text-sm font-semibold text-white">Scan Bill</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/route/amanzi')}
            className="flex-1 items-center justify-center gap-2 bg-surface-dark p-4 rounded-2xl border border-white/5"
          >
            <View className="w-10 h-10 rounded-full bg-blue-500/10 items-center justify-center">
              <Car size={20} color="#60a5fa" />
            </View>
            <Text className="text-sm font-semibold text-white">Transport</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

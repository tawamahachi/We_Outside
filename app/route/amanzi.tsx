import { View, Text, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Wallet, Car, Clock, ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import Svg, { Path, Circle as SvgCircle } from 'react-native-svg';

const TRANSPORT_OPTIONS = [
  { id: 'hwindi', name: 'Hwindi', price: 4.50, time: '15 mins', tag: 'Fastest', remaining: 20.50 },
  { id: 'indrive', name: 'InDrive', price: 4.00, time: '18 mins', tag: null, remaining: 21.00 },
  { id: 'kombi', name: 'Local Kombi', price: 1.00, time: '35 mins', tag: 'Best Value', remaining: 24.00 },
];

export default function RouteAmanziScreen() {
  const router = useRouter();
  const [selected, setSelected] = useState('hwindi');

  return (
    <View className="flex-1 bg-background-dark">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Header */}
        <View className="absolute top-0 left-0 right-0 z-20 pt-14">
          <View className="flex-row items-center px-4">
            <Pressable onPress={() => router.back()} className="bg-surface-dark/80 rounded-full p-2.5">
              <ArrowLeft size={22} color="#ffffff" />
            </Pressable>
            <Text className="flex-1 text-center text-white text-lg font-bold pr-10">Route to Amanzi</Text>
          </View>
        </View>

        {/* Map Placeholder */}
        <View className="h-64 bg-surface-dark relative overflow-hidden">
          <View className="absolute inset-0 items-center justify-center">
            <Svg width={300} height={200} viewBox="0 0 400 300">
              <Path
                d="M 120 280 C 150 250, 180 200, 220 150 S 300 100, 320 80"
                fill="none"
                stroke="#13ec5b"
                strokeDasharray="10, 5"
                strokeLinecap="round"
                strokeWidth={4}
              />
              <SvgCircle cx={120} cy={280} r={8} fill="#13ec5b" />
              <SvgCircle cx={320} cy={80} r={8} fill="#ffffff" stroke="#13ec5b" strokeWidth={3} />
            </Svg>
          </View>
          <View className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t" style={{ backgroundColor: 'rgba(17,34,23,0.8)' }} />
        </View>

        <View className="px-5 -mt-6 z-10">
          {/* Budget Card */}
          <View className="bg-surface-dark border border-white/10 rounded-xl p-4 mb-6 flex-row items-center justify-between">
            <View>
              <Text className="text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">Starting Budget</Text>
              <Text className="text-3xl font-bold text-white">$25.00</Text>
            </View>
            <View className="w-12 h-12 rounded-full bg-primary/20 items-center justify-center">
              <Wallet size={24} color="#13ec5b" />
            </View>
          </View>

          <Text className="text-slate-300 text-sm font-semibold mb-3">Select Transport</Text>

          {/* Transport Options */}
          <View className="gap-3">
            {TRANSPORT_OPTIONS.map((opt) => {
              const isSelected = selected === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setSelected(opt.id)}
                  className={`flex-row items-center bg-surface-dark rounded-xl p-4 border-2 ${isSelected ? 'border-primary' : 'border-white/10'}`}
                >
                  <View className="w-12 h-12 rounded-lg bg-primary/20 items-center justify-center">
                    <Car size={24} color={isSelected ? '#13ec5b' : '#94a3b8'} />
                  </View>
                  <View className="flex-1 ml-4">
                    <View className="flex-row justify-between items-center mb-0.5">
                      <Text className="text-white font-bold text-lg">{opt.name}</Text>
                      <Text className={`font-bold text-lg ${opt.id === 'kombi' ? 'text-primary' : 'text-white'}`}>
                        ${opt.price.toFixed(2)}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-2 mb-1">
                      <View className="flex-row items-center gap-1">
                        <Clock size={12} color="#94a3b8" />
                        <Text className="text-xs text-slate-400">{opt.time}</Text>
                      </View>
                      {opt.tag && (
                        <>
                          <Text className="text-xs text-slate-400">•</Text>
                          <Text className="text-xs text-primary/80">{opt.tag}</Text>
                        </>
                      )}
                    </View>
                    <Text className="text-primary text-sm font-medium">
                      Leaves <Text className="font-bold">${opt.remaining.toFixed(2)}</Text> for food
                    </Text>
                  </View>
                  {/* Radio */}
                  <View className={`w-5 h-5 rounded-full border-2 items-center justify-center ml-2 ${isSelected ? 'border-primary' : 'border-slate-600'}`}>
                    {isSelected && <View className="w-2.5 h-2.5 rounded-full bg-primary" />}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Bottom Action */}
      <View className="absolute bottom-0 left-0 right-0 p-5 bg-background-dark/95 border-t border-white/10">
        <Pressable
          onPress={() => router.back()}
          className="bg-primary rounded-xl py-4 items-center flex-row justify-center gap-2"
        >
          <Text className="text-background-dark font-bold text-lg">Confirm Transport</Text>
          <ArrowRight size={22} color="#112217" />
        </Pressable>
      </View>
    </View>
  );
}

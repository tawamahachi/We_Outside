import { View, Text, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronDown, History as HistoryIcon } from 'lucide-react-native';
import { Image } from 'expo-image';
import Svg, { Circle as SvgCircle } from 'react-native-svg';

export default function HistoryScreen() {
  const router = useRouter();

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="px-6 pt-14 pb-4 flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2">
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <Text className="text-xl font-bold text-white">Vibe History</Text>
        <Pressable className="flex-row items-center gap-1">
          <Text className="text-sm font-medium text-primary">This Month</Text>
          <ChevronDown size={16} color="#13ec5b" />
        </Pressable>
      </View>

      <View className="px-6">
        {/* Vibe Summary Card */}
        <View className="bg-surface-dark rounded-2xl p-6 border border-white/5 mb-8">
          <View className="items-center">
            <Text className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-6">Vibe Summary</Text>
            
            {/* Donut Chart */}
            <View className="w-48 h-48 items-center justify-center mb-6">
              <Svg width={192} height={192} viewBox="0 0 100 100">
                <SvgCircle cx="50" cy="50" r="40" fill="transparent" stroke="#2A4535" strokeWidth={12} />
                <SvgCircle cx="50" cy="50" r="40" fill="transparent" stroke="#13ec5b" strokeWidth={12}
                  strokeDasharray="113 251" strokeDashoffset={0} strokeLinecap="round"
                  rotation={-90} origin="50, 50" />
                <SvgCircle cx="50" cy="50" r="40" fill="transparent" stroke="#ffffff" strokeWidth={12}
                  strokeDasharray="75 251" strokeDashoffset={-120} strokeLinecap="round"
                  rotation={-90} origin="50, 50" />
                <SvgCircle cx="50" cy="50" r="40" fill="transparent" stroke="#4a7c5f" strokeWidth={12}
                  strokeDasharray="63 251" strokeDashoffset={-200} strokeLinecap="round"
                  rotation={-90} origin="50, 50" />
              </Svg>
              <View className="absolute items-center justify-center">
                <Text className="text-3xl font-bold text-white">14</Text>
                <Text className="text-xs text-slate-400">Outings</Text>
              </View>
            </View>

            {/* Legend */}
            <View className="flex-row flex-wrap justify-center gap-4">
              <View className="flex-row items-center gap-2">
                <View className="w-3 h-3 rounded-full bg-primary" />
                <Text className="text-xs text-slate-300">Cozy (45%)</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <View className="w-3 h-3 rounded-full bg-white" />
                <Text className="text-xs text-slate-300">Lively (30%)</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <View className="w-3 h-3 rounded-full" style={{ backgroundColor: '#4a7c5f' }} />
                <Text className="text-xs text-slate-300">Chill (25%)</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Timeline */}
        <View className="flex-row items-center gap-2 mb-6">
          <HistoryIcon size={18} color="#13ec5b" />
          <Text className="text-lg font-bold text-white">Recent Activity</Text>
        </View>

        <View className="gap-8 pl-4">
          {/* Entry 1 */}
          <View className="pl-8">
            <Text className="text-xs font-medium text-primary mb-2">Yesterday, 7:30 PM</Text>
            <View className="bg-surface-dark rounded-xl p-4 border border-white/5">
              <View className="flex-row gap-4 mb-3">
                <Image
                  source={{ uri: 'https://picsum.photos/seed/history1/200/200' }}
                  style={{ width: 64, height: 64, borderRadius: 8 }}
                  contentFit="cover"
                />
                <View className="flex-1">
                  <View className="flex-row justify-between items-start mb-1">
                    <Text className="font-bold text-white text-base">Amanzi Restaurant</Text>
                    <View className="bg-primary/20 px-2 py-0.5 rounded-full border border-primary/20">
                      <Text className="text-primary text-[10px] font-bold uppercase">Cozy</Text>
                    </View>
                  </View>
                  <Text className="text-xs text-slate-400">Highlands, Harare</Text>
                </View>
              </View>
              <View className="gap-1.5">
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-300">Budget</Text>
                  <Text className="text-xs text-primary">$22 / $25</Text>
                </View>
                <View className="h-2 bg-black/40 rounded-full overflow-hidden">
                  <View className="h-full bg-primary rounded-full" style={{ width: '88%' }} />
                </View>
                <Text className="text-[10px] text-slate-500 text-right">You saved $3 on this meal!</Text>
              </View>
            </View>
          </View>

          {/* Entry 2 */}
          <View className="pl-8">
            <Text className="text-xs font-medium text-slate-400 mb-2">12 Oct, 1:15 PM</Text>
            <View className="bg-surface-dark rounded-xl p-4 border border-white/5">
              <View className="flex-row gap-4 mb-3">
                <Image
                  source={{ uri: 'https://picsum.photos/seed/history2/200/200' }}
                  style={{ width: 64, height: 64, borderRadius: 8 }}
                  contentFit="cover"
                />
                <View className="flex-1">
                  <View className="flex-row justify-between items-start mb-1">
                    <Text className="font-bold text-white text-base">The Village Market</Text>
                    <View className="bg-white/10 px-2 py-0.5 rounded-full border border-white/10">
                      <Text className="text-white text-[10px] font-bold uppercase">Lively</Text>
                    </View>
                  </View>
                  <Text className="text-xs text-slate-400">Borrowdale, Harare</Text>
                </View>
              </View>
              <View className="gap-1.5">
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-300">Budget</Text>
                  <Text className="text-xs text-yellow-400">$12 / $10</Text>
                </View>
                <View className="h-2 bg-black/40 rounded-full overflow-hidden">
                  <View className="h-full bg-yellow-400 rounded-full" style={{ width: '100%' }} />
                </View>
                <Text className="text-[10px] text-slate-500 text-right">Over budget by $2</Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

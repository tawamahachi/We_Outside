import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, MapPin, Star, Car, Utensils, Clock, ChevronDown } from 'lucide-react-native';
import { Image } from 'expo-image';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';

export default function PlanScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [restaurants, setRestaurants] = useState<RestaurantListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const budget = Number(params.budget) || 25;
  const vibe = (params.vibe as string) || '';

  useEffect(() => {
    let data = getAllRestaurants();
    if (vibe) {
      data = data.filter(r => r.vibes.includes(vibe));
    }
    data = data.filter(r => r.costPerPerson <= budget);
    data = data.sort((a, b) => b.rating - a.rating).slice(0, 5);
    setRestaurants(data);
    setLoading(false);
  }, [budget, vibe]);

  if (loading) {
    return (
      <View className="flex-1 bg-background-dark items-center justify-center">
        <ActivityIndicator size="large" color="#13ec5b" />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="px-5 pt-14 pb-4 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2">
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <View className="flex-1">
          <Text className="text-xl font-bold text-white">Your Date Plan</Text>
          <Text className="text-xs text-text-muted">${budget} budget{vibe ? ` • ${vibe} vibe` : ''}</Text>
        </View>
      </View>

      <View className="px-5 gap-4">
        {/* Budget Summary */}
        <View className="bg-surface-dark rounded-2xl p-4 border border-white/5">
          <View className="flex-row justify-between items-center mb-2">
            <Text className="text-sm text-slate-400">Budget</Text>
            <Text className="text-xl font-bold text-primary">${budget}</Text>
          </View>
          <View className="h-2 bg-black/40 rounded-full overflow-hidden">
            <View className="h-full bg-primary rounded-full" style={{ width: '100%' }} />
          </View>
        </View>

        {/* Suggested Stops */}
        <Text className="text-lg font-bold text-white">Top Picks for You</Text>
        {restaurants.length === 0 ? (
          <View className="bg-surface-dark rounded-2xl p-8 items-center border border-white/5">
            <Utensils size={32} color="#92c9a4" />
            <Text className="text-white font-bold mt-3 mb-1">No matches found</Text>
            <Text className="text-text-muted text-sm text-center">Try increasing your budget or changing the vibe filter.</Text>
          </View>
        ) : (
          restaurants.map((r, idx) => (
            <Pressable
              key={r.id}
              onPress={() => router.push(`/restaurant/${r.slug}`)}
              className="bg-surface-dark rounded-2xl overflow-hidden border border-white/5"
            >
              <Image
                source={{ uri: r.image }}
                style={{ width: '100%', height: 140 }}
                contentFit="cover"
              />
              <View className="p-4">
                <View className="flex-row items-center gap-2 mb-1">
                  <View className="bg-primary/20 w-6 h-6 rounded-full items-center justify-center">
                    <Text className="text-primary text-xs font-bold">{idx + 1}</Text>
                  </View>
                  <Text className="text-white font-bold text-base flex-1" numberOfLines={1}>{r.name}</Text>
                  <Text className="text-primary font-bold">{r.priceLevel}</Text>
                </View>
                <Text className="text-text-muted text-xs mb-2" numberOfLines={1}>{r.location}</Text>
                <View className="flex-row items-center gap-3">
                  <View className="flex-row items-center gap-1">
                    <Star size={12} color="#fcd116" fill="#fcd116" />
                    <Text className="text-xs text-white">{r.rating.toFixed(1)}</Text>
                  </View>
                  <Text className="text-xs text-text-muted">~${r.costPerPerson}/person</Text>
                  <View className="flex-row items-center gap-1">
                    <Car size={12} color="#92c9a4" />
                    <Text className="text-xs text-text-muted">~${r.estimatedTaxi}</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </ScrollView>
  );
}

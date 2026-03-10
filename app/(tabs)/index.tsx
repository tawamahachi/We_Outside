import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Flame, Star, Heart, Tent, Wine, Coffee, Music, Utensils, Users, ArrowRight, MapPin, User } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

const VIBE_FILTERS = [
  { label: 'All Vibes', value: '', icon: Flame },
  { label: 'Relaxed', value: 'relaxed', icon: Coffee },
  { label: 'Adventure', value: 'adventure', icon: Tent },
  { label: 'Romantic', value: 'romantic', icon: Heart },
  { label: 'Fine Dining', value: 'fine-dining', icon: Wine },
  { label: 'Lively', value: 'lively', icon: Music },
  { label: 'Family', value: 'family', icon: Users },
  { label: 'Casual', value: 'casual', icon: Utensils },
];

const PEOPLE_OPTIONS = [
  { label: 'Solo', value: 1, icon: User },
  { label: 'Couple', value: 2, icon: Heart },
  { label: 'Group (3+)', value: 3, icon: Users },
];

const STOP_OPTIONS = [
  { label: '1 Spot', value: 1 },
  { label: '2 Spots', value: 2 },
  { label: '3 Spots', value: 3 },
];



export default function HomeScreen() {
  const router = useRouter();
  const [budget, setBudget] = useState(50);
  const [selectedVibe, setSelectedVibe] = useState('');
  const [peopleCount, setPeopleCount] = useState(2);
  const [stopCount, setStopCount] = useState(2);

  const [trending, setTrending] = useState<RestaurantListItem[]>([]);

  useEffect(() => {
    getAllRestaurants().then((data) => {
      setTrending(data.filter(r => r.trending).slice(0, 5));
    });
  }, []);

  const planUrl = `/plan?budget=${budget}&vibe=${selectedVibe}&people=${peopleCount}&stops=${stopCount}`;

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="px-5 pt-14 pb-4 items-center">
        <Text className="text-3xl font-bold text-white tracking-tight text-center">Harare Vibe</Text>
        <Text className="text-sm text-text-muted mt-1 text-center">Pamberi ne enjoyment! 🇿🇼</Text>
      </View>

      {/* Budget Slider — for two people */}
      <View className="px-5 mb-5">
        <View className="bg-surface-dark rounded-2xl p-4 border border-white/10">
          <View className="flex-row justify-between items-center mb-2">
            <Text className="text-sm font-semibold text-white">Total budget ({peopleCount === 1 ? '1 person' : `${peopleCount} people`})</Text>
            <Text className="text-primary font-bold text-lg">${budget}</Text>
          </View>
          <Slider
            minimumValue={10}
            maximumValue={200}
            step={5}
            value={budget}
            onValueChange={setBudget}
            minimumTrackTintColor="#13ec5b"
            maximumTrackTintColor="#1a2f23"
            thumbTintColor="#13ec5b"
            style={{ width: '100%', height: 40 }}
          />
          <View className="flex-row justify-between mt-1">
            <Text className="text-xs text-text-muted">$10</Text>
            <Text className="text-xs text-text-muted">$200</Text>
          </View>
        </View>
      </View>

      {/* People Count */}
      <View className="mb-5 items-center">
        <Text className="text-xs font-bold text-text-muted uppercase tracking-widest px-5 mb-2 text-center">Who's Going</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="px-5" contentContainerStyle={{ gap: 8 }}>
          {PEOPLE_OPTIONS.map(opt => {
            const Icon = opt.icon;
            const active = peopleCount === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setPeopleCount(opt.value)}
                className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full border ${active ? 'bg-primary border-primary' : 'bg-surface-dark border-white/10'}`}
              >
                <Icon size={14} color={active ? '#112217' : '#ffffff'} />
                <Text className={`text-xs font-semibold ${active ? 'text-background-dark' : 'text-white'}`}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Number of Stops */}
      <View className="mb-5 items-center">
        <Text className="text-xs font-bold text-text-muted uppercase tracking-widest px-5 mb-2 text-center">How Many Spots</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="px-5" contentContainerStyle={{ gap: 8 }}>
          {STOP_OPTIONS.map(opt => {
            const active = stopCount === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setStopCount(opt.value)}
                className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full border ${active ? 'bg-primary border-primary' : 'bg-surface-dark border-white/10'}`}
              >
                <MapPin size={14} color={active ? '#112217' : '#ffffff'} />
                <Text className={`text-xs font-semibold ${active ? 'text-background-dark' : 'text-white'}`}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Vibe Filters */}
      <View className="mb-5 items-center">
        <Text className="text-xs font-bold text-text-muted uppercase tracking-widest px-5 mb-2 text-center">Activity Vibe</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="px-5" contentContainerStyle={{ gap: 8 }}>
          {VIBE_FILTERS.map(vibe => {
            const Icon = vibe.icon;
            const active = selectedVibe === vibe.value;
            return (
              <Pressable
                key={vibe.value}
                onPress={() => setSelectedVibe(vibe.value)}
                className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full border ${active ? 'bg-primary border-primary' : 'bg-surface-dark border-white/10'}`}
              >
                <Icon size={14} color={active ? '#112217' : '#ffffff'} />
                <Text className={`text-xs font-semibold ${active ? 'text-background-dark' : 'text-white'}`}>{vibe.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>



      {/* Trending Now */}
      {trending.length > 0 && (
        <View className="mb-6">
          <View className="flex-row items-center justify-center gap-2 px-5 mb-3">
            <Flame size={18} color="#13ec5b" />
            <Text className="text-lg font-bold text-white">Trending Now</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="px-5" contentContainerStyle={{ gap: 12, flexGrow: 1, justifyContent: 'center' }}>
            {trending.map((r) => (
              <Pressable
                key={r.id}
                onPress={() => router.push(`/restaurant/${r.slug}`)}
                className="w-44"
              >
                <View className="rounded-2xl overflow-hidden bg-surface-dark border border-white/10">
                  <Image
                    source={{ uri: r.image }}
                    style={{ width: '100%', height: 120 }}
                    contentFit="cover"
                  />
                  <View className="p-3">
                    <Text className="text-white font-bold text-sm" numberOfLines={1}>{r.name}</Text>
                    <Text className="text-text-muted text-xs mt-0.5" numberOfLines={1}>{r.location}</Text>
                    <View className="flex-row items-center gap-1 mt-1.5">
                      <Star size={12} color="#fcd116" fill="#fcd116" />
                      <Text className="text-xs text-white font-medium">{r.rating.toFixed(1)}</Text>
                      <Text className="text-xs text-text-muted ml-1">{r.priceLevel}</Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Generate Plan CTA */}
      <View className="px-5 mb-6">
        <Pressable
          onPress={() => router.push(planUrl as any)}
          className="bg-primary rounded-2xl p-4 flex-row items-center justify-center gap-3"
        >
          <View className="bg-background-dark/30 rounded-full p-2">
            <Flame size={24} color="#112217" />
          </View>
          <View className="flex-1">
            <Text className="text-background-dark font-bold text-base text-center">Generate AI Plan ✨</Text>
            <Text className="text-background-dark/70 text-xs text-center">Curated by AI for your ${budget} budget · {peopleCount === 1 ? '1 person' : `${peopleCount} people`} · {stopCount} {stopCount === 1 ? 'spot' : 'spots'}</Text>
          </View>
          <ArrowRight size={20} color="#112217" />
        </Pressable>
      </View>
    </ScrollView>
  );
}

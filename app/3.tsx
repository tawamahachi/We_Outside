import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, Sparkles, Zap } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 3: TROPICAL POP
 * Maximalist festival energy, vibrant colors, playful rounded shapes
 * Deep purple bg, hot pink, electric cyan, mango accents
 */

const C = {
  bg: '#1A0E3E',
  surface: '#2D1B69',
  card: '#3A2580',
  text: '#FFFFFF',
  muted: '#B8A8D9',
  pink: '#FF2D87',
  cyan: '#00E5FF',
  mango: '#FFB800',
  lime: '#A8FF3E',
  gradient1: '#FF2D87',
  gradient2: '#6C2BD9',
};

const VIBE_FILTERS = [
  { label: 'All 🔥', value: '', icon: Flame },
  { label: 'Cozy ☕', value: 'cozy', icon: Coffee },
  { label: 'Lively 🎵', value: 'lively', icon: Music },
  { label: 'Romantic 💕', value: 'romantic', icon: Heart },
  { label: 'Outdoor 🌴', value: 'outdoor', icon: Tent },
  { label: 'Family 👨‍👩‍👧', value: 'family', icon: Users },
  { label: 'Casual 🍔', value: 'casual', icon: Utensils },
  { label: 'Upscale 🥂', value: 'upscale', icon: Wine },
];

function BounceIn({ children, delay = 0, style }: any) {
  const scale = useRef(new Animated.Value(0.8)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, delay, friction: 5, tension: 100, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 300, delay, useNativeDriver: true }),
    ]).start();
  }, []);
  return <Animated.View style={[style, { opacity, transform: [{ scale }] }]}>{children}</Animated.View>;
}

export default function TropicalPop() {
  const router = useRouter();
  const [restaurants, setRestaurants] = useState<RestaurantListItem[]>([]);
  const [filtered, setFiltered] = useState<RestaurantListItem[]>([]);
  const [budget, setBudget] = useState(25);
  const [selectedVibe, setSelectedVibe] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAllRestaurants().then((data) => {
      setRestaurants(data);
      setFiltered(data);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    let result = restaurants;
    if (selectedVibe) result = result.filter(r => r.vibes.includes(selectedVibe));
    if (budget < 50) result = result.filter(r => r.costPerPerson <= budget);
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(r => r.name.toLowerCase().includes(q) || r.location.toLowerCase().includes(q));
    }
    setFiltered(result);
  }, [selectedVibe, budget, search, restaurants]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={C.pink} />
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header — playful, emoji-rich */}
      <BounceIn>
        <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16 }}>
          <Text style={{ fontSize: 14, color: C.cyan, fontWeight: '800', letterSpacing: 1 }}>🌍 HARARE, ZIMBABWE</Text>
          <Text style={{ fontSize: 42, fontWeight: '900', color: C.text, lineHeight: 48, marginTop: 4 }}>
            We Outside! 🎉
          </Text>
          <Text style={{ fontSize: 15, color: C.muted, fontWeight: '500', marginTop: 4 }}>
            Find your perfect spot tonight ✨
          </Text>
        </View>
      </BounceIn>

      {/* Search — rounded, glowing */}
      <BounceIn delay={80}>
        <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
          <View style={{
            flexDirection: 'row', alignItems: 'center',
            backgroundColor: C.surface, borderRadius: 24,
            paddingHorizontal: 16, paddingVertical: 12,
            borderWidth: 2, borderColor: C.pink + '40',
          }}>
            <Search size={18} color={C.pink} />
            <TextInput
              style={{ flex: 1, marginLeft: 10, fontSize: 15, color: C.text, fontWeight: '600' }}
              placeholder="Where we going? 🔍"
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>
      </BounceIn>

      {/* Budget — vibrant slider */}
      <BounceIn delay={120}>
        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
          <View style={{
            backgroundColor: C.surface, borderRadius: 24, padding: 20,
            borderWidth: 2, borderColor: C.mango + '30',
          }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: C.mango }}>💰 Budget vibe</Text>
              <View style={{ backgroundColor: C.mango, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4 }}>
                <Text style={{ fontSize: 20, fontWeight: '900', color: C.bg }}>${budget}</Text>
              </View>
            </View>
            <Slider
              minimumValue={5} maximumValue={50} step={1} value={budget}
              onValueChange={setBudget}
              minimumTrackTintColor={C.mango}
              maximumTrackTintColor={C.card}
              thumbTintColor={C.mango}
              style={{ width: '100%', height: 36 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
              <Text style={{ fontSize: 11, color: C.muted, fontWeight: '600' }}>$5 💸</Text>
              <Text style={{ fontSize: 11, color: C.muted, fontWeight: '600' }}>$50+ 🤑</Text>
            </View>
          </View>
        </View>
      </BounceIn>

      {/* Vibe Filters — colorful bouncing pills */}
      <BounceIn delay={160}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {VIBE_FILTERS.map((vibe, i) => {
            const active = selectedVibe === vibe.value;
            const colors = [C.pink, C.cyan, C.mango, C.lime, C.pink, C.cyan, C.mango, C.lime];
            const pillColor = colors[i % colors.length];
            return (
              <Pressable
                key={vibe.value}
                onPress={() => setSelectedVibe(vibe.value)}
                style={{
                  paddingHorizontal: 16, paddingVertical: 10,
                  borderRadius: 20,
                  backgroundColor: active ? pillColor : C.surface,
                  borderWidth: 2, borderColor: active ? pillColor : C.card,
                }}
              >
                <Text style={{
                  fontSize: 12, fontWeight: '800',
                  color: active ? C.bg : C.text,
                }}>{vibe.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </BounceIn>

      {/* Trending — large overlapping cards */}
      {trending.length > 0 && (
        <BounceIn delay={200}>
          <View style={{ marginTop: 24, marginBottom: 20 }}>
            <View style={{ paddingHorizontal: 20, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 24 }}>🔥</Text>
              <Text style={{ fontSize: 20, fontWeight: '900', color: C.text }}>Trending rn</Text>
              <Text style={{ fontSize: 12, color: C.pink, fontWeight: '700' }}>HOT</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>
              {trending.map((r, i) => {
                const borderColors = [C.pink, C.cyan, C.mango, C.lime, C.pink];
                return (
                  <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)}
                    style={{ width: 180 }}>
                    <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 3, borderColor: borderColors[i % borderColors.length] }}>
                      <Image source={{ uri: r.image }} style={{ width: '100%', height: 130 }} contentFit="cover" />
                      <View style={{ padding: 12, backgroundColor: C.card }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: C.text }} numberOfLines={1}>{r.name}</Text>
                        <Text style={{ fontSize: 11, color: C.muted, marginTop: 2 }} numberOfLines={1}>{r.location}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                          <View style={{ backgroundColor: C.mango, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                            <Text style={{ fontSize: 11, fontWeight: '900', color: C.bg }}>★ {r.rating.toFixed(1)}</Text>
                          </View>
                          <Text style={{ fontSize: 11, fontWeight: '600', color: C.muted }}>{r.priceLevel}</Text>
                        </View>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </BounceIn>
      )}

      {/* Scan CTA — gradient-like bold banner */}
      <BounceIn delay={250}>
        <Pressable onPress={() => router.push('/scan/capture')} style={{
          marginHorizontal: 20, marginBottom: 24,
          backgroundColor: C.pink, borderRadius: 20,
          padding: 18, flexDirection: 'row', alignItems: 'center',
          borderWidth: 3, borderColor: C.cyan,
        }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 14, padding: 10, marginRight: 12 }}>
            <ScanLine size={22} color={C.pink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: '#FFF' }}>📸 Scan a Menu!</Text>
            <Text style={{ fontSize: 12, color: '#FFF', opacity: 0.85, fontWeight: '500' }}>Snap it → We analyze it 🧠</Text>
          </View>
          <ArrowRight size={22} color="#FFF" />
        </Pressable>
      </BounceIn>

      {/* All Spots — colorful cards */}
      <View style={{ paddingHorizontal: 20 }}>
        <Text style={{ fontSize: 18, fontWeight: '900', color: C.text, marginBottom: 16 }}>
          🗺️ {filtered.length} spot{filtered.length !== 1 ? 's' : ''} found
        </Text>

        {filtered.map((r, i) => {
          const accents = [C.pink, C.cyan, C.mango, C.lime];
          const accent = accents[i % accents.length];
          return (
            <BounceIn key={r.id} delay={300 + i * 40}>
              <Pressable
                onPress={() => router.push(`/restaurant/${r.slug}`)}
                style={{
                  marginBottom: 16, borderRadius: 20, overflow: 'hidden',
                  backgroundColor: C.card, borderWidth: 2, borderColor: accent + '50',
                }}
              >
                <View>
                  <Image source={{ uri: r.image }} style={{ width: '100%', height: 170 }} contentFit="cover" />
                  <View style={{
                    position: 'absolute', top: 12, right: 12,
                    backgroundColor: accent, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4,
                  }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: C.bg }}>★ {r.rating.toFixed(1)}</Text>
                  </View>
                </View>
                <View style={{ padding: 16 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }} numberOfLines={1}>{r.name}</Text>
                      <Text style={{ fontSize: 12, color: C.muted, marginTop: 2, fontWeight: '500' }}>{r.location}</Text>
                    </View>
                    <View style={{ backgroundColor: C.surface, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: accent }}>{r.priceLevel}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: C.mango }}>${r.costPerPerson}</Text>
                      <Text style={{ fontSize: 10, color: C.muted }}>pp</Text>
                    </View>
                    <Text style={{ color: C.card }}>|</Text>
                    <Text style={{ fontSize: 12, color: C.muted }}>🚕 ${r.estimatedTaxi}</Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
                    {r.vibes.map((v, vi) => {
                      const tagColors = [C.pink, C.cyan, C.mango, C.lime];
                      const tc = tagColors[(vi) % tagColors.length];
                      return (
                        <View key={`${r.id}-${v}-${vi}`} style={{
                          backgroundColor: tc + '20', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
                          borderWidth: 1, borderColor: tc + '40',
                        }}>
                          <Text style={{ fontSize: 10, fontWeight: '700', color: tc, textTransform: 'uppercase' }}>{v}</Text>
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>
              </Pressable>
            </BounceIn>
          );
        })}
      </View>
    </ScrollView>
  );
}

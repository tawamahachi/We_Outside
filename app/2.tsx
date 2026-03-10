import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 2: LUXURY NOIR
 * High-end private members club aesthetic
 * True black, gold accents, wide tracked elegant type, generous whitespace
 */

const C = {
  bg: '#0A0A0A',
  surface: '#141414',
  card: '#1A1A1A',
  text: '#F5F0E8',
  muted: '#7A7167',
  gold: '#C9A84C',
  goldLight: '#E8D5A3',
  divider: '#2A2520',
};

const VIBE_FILTERS = [
  { label: 'All', value: '', icon: Flame },
  { label: 'Cozy', value: 'cozy', icon: Coffee },
  { label: 'Lively', value: 'lively', icon: Music },
  { label: 'Romantic', value: 'romantic', icon: Heart },
  { label: 'Outdoor', value: 'outdoor', icon: Tent },
  { label: 'Family', value: 'family', icon: Users },
  { label: 'Casual', value: 'casual', icon: Utensils },
  { label: 'Upscale', value: 'upscale', icon: Wine },
];

function FadeIn({ children, delay = 0, style }: any) {
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 700, delay, useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[style, { opacity: fade }]}>{children}</Animated.View>;
}

function GoldLine() {
  return <View style={{ height: 1, backgroundColor: C.gold, opacity: 0.2, marginVertical: 20 }} />;
}

export default function LuxuryNoir() {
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
        <ActivityIndicator size="large" color={C.gold} />
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 80 }}>
      {/* Header — minimal luxury */}
      <FadeIn>
        <View style={{ paddingHorizontal: 24, paddingTop: 72, paddingBottom: 24, alignItems: 'center' }}>
          <Text style={{ fontSize: 10, fontWeight: '300', color: C.gold, letterSpacing: 8, textTransform: 'uppercase', marginBottom: 12 }}>
            ✦ CURATED DINING ✦
          </Text>
          <Text style={{ fontSize: 38, fontWeight: '200', color: C.text, letterSpacing: 8, textTransform: 'uppercase', textAlign: 'center' }}>
            HARARE
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '200', color: C.muted, letterSpacing: 6, textTransform: 'uppercase', marginTop: 4 }}>
            VIBE GUIDE
          </Text>
          <View style={{ width: 40, height: 1, backgroundColor: C.gold, marginTop: 20 }} />
        </View>
      </FadeIn>

      {/* Search — slim gold-bordered */}
      <FadeIn delay={100}>
        <View style={{ paddingHorizontal: 24, marginBottom: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 0.5, borderColor: C.gold, borderRadius: 0, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: C.surface }}>
            <Search size={14} color={C.gold} />
            <TextInput
              style={{ flex: 1, marginLeft: 12, fontSize: 13, color: C.text, fontWeight: '300', letterSpacing: 2 }}
              placeholder="Search..."
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>
      </FadeIn>

      {/* Budget — elegant */}
      <FadeIn delay={150}>
        <View style={{ paddingHorizontal: 24, marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
            <Text style={{ fontSize: 10, color: C.muted, letterSpacing: 4, textTransform: 'uppercase', fontWeight: '400' }}>Budget</Text>
            <Text style={{ fontSize: 28, fontWeight: '200', color: C.gold, letterSpacing: 2 }}>${budget}</Text>
          </View>
          <Slider
            minimumValue={5} maximumValue={50} step={1} value={budget}
            onValueChange={setBudget}
            minimumTrackTintColor={C.gold}
            maximumTrackTintColor={C.divider}
            thumbTintColor={C.goldLight}
            style={{ width: '100%', height: 30 }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Text style={{ fontSize: 9, color: C.muted, letterSpacing: 3 }}>$5</Text>
            <Text style={{ fontSize: 9, color: C.muted, letterSpacing: 3 }}>$50+</Text>
          </View>
        </View>
      </FadeIn>

      <View style={{ paddingHorizontal: 24 }}><GoldLine /></View>

      {/* Vibe Filters — floating pills */}
      <FadeIn delay={200}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 10 }}>
          {VIBE_FILTERS.map(vibe => {
            const active = selectedVibe === vibe.value;
            const Icon = vibe.icon;
            return (
              <Pressable
                key={vibe.value}
                onPress={() => setSelectedVibe(vibe.value)}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 6,
                  paddingHorizontal: 16, paddingVertical: 8,
                  borderWidth: 0.5,
                  borderColor: active ? C.gold : C.divider,
                  backgroundColor: active ? C.gold + '15' : 'transparent',
                  borderRadius: 20,
                }}
              >
                <Icon size={12} color={active ? C.gold : C.muted} />
                <Text style={{ fontSize: 10, fontWeight: '400', letterSpacing: 3, color: active ? C.gold : C.muted, textTransform: 'uppercase' }}>
                  {vibe.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </FadeIn>

      <View style={{ paddingHorizontal: 24 }}><GoldLine /></View>

      {/* Trending — horizontal luxury cards */}
      {trending.length > 0 && (
        <FadeIn delay={250}>
          <View style={{ marginBottom: 8 }}>
            <View style={{ paddingHorizontal: 24, marginBottom: 16 }}>
              <Text style={{ fontSize: 10, color: C.gold, letterSpacing: 6, textTransform: 'uppercase', fontWeight: '400' }}>✦ Trending</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 16 }}>
              {trending.map((r) => (
                <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)}
                  style={{ width: 220 }}>
                  <View style={{ borderRadius: 2, overflow: 'hidden' }}>
                    <Image source={{ uri: r.image }} style={{ width: '100%', height: 140 }} contentFit="cover" />
                    <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 14, backgroundColor: 'rgba(0,0,0,0.65)' }}>
                      <Text style={{ fontSize: 13, fontWeight: '300', color: C.text, letterSpacing: 1 }} numberOfLines={1}>{r.name}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                        <Text style={{ fontSize: 11, color: C.gold, fontWeight: '400' }}>{r.rating.toFixed(1)} ★</Text>
                        <Text style={{ fontSize: 11, color: C.muted }}>{r.priceLevel}</Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <View style={{ paddingHorizontal: 24 }}><GoldLine /></View>
        </FadeIn>
      )}

      {/* Scan CTA — understated luxury */}
      <FadeIn delay={300}>
        <Pressable onPress={() => router.push('/scan/capture')} style={{
          marginHorizontal: 24, marginBottom: 8,
          borderWidth: 0.5, borderColor: C.gold,
          padding: 20, flexDirection: 'row', alignItems: 'center',
        }}>
          <ScanLine size={20} color={C.gold} />
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Text style={{ fontSize: 12, fontWeight: '300', color: C.text, letterSpacing: 3, textTransform: 'uppercase' }}>Scan Menu</Text>
            <Text style={{ fontSize: 10, color: C.muted, letterSpacing: 1, marginTop: 2 }}>Instant analysis & insights</Text>
          </View>
          <ArrowRight size={16} color={C.gold} />
        </Pressable>
        <View style={{ paddingHorizontal: 24 }}><GoldLine /></View>
      </FadeIn>

      {/* Restaurant listings — elegant cards */}
      <View style={{ paddingHorizontal: 24 }}>
        <Text style={{ fontSize: 10, color: C.muted, letterSpacing: 4, textTransform: 'uppercase', marginBottom: 20 }}>
          {filtered.length} Establishment{filtered.length !== 1 ? 's' : ''}
        </Text>

        {filtered.map((r, i) => (
          <FadeIn key={r.id} delay={350 + i * 60}>
            <Pressable
              onPress={() => router.push(`/restaurant/${r.slug}`)}
              style={{ marginBottom: 20, backgroundColor: C.card, borderRadius: 2, overflow: 'hidden' }}
            >
              <Image source={{ uri: r.image }} style={{ width: '100%', height: 180 }} contentFit="cover" />
              <View style={{ padding: 20 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '300', color: C.text, letterSpacing: 2 }} numberOfLines={1}>{r.name}</Text>
                    <Text style={{ fontSize: 11, color: C.muted, letterSpacing: 1, marginTop: 4 }}>{r.location}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 20, fontWeight: '200', color: C.gold }}>{r.rating.toFixed(1)}</Text>
                    <Text style={{ fontSize: 9, color: C.muted, letterSpacing: 2 }}>RATING</Text>
                  </View>
                </View>
                <View style={{ height: 0.5, backgroundColor: C.divider, marginVertical: 14 }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
                  <View>
                    <Text style={{ fontSize: 14, fontWeight: '300', color: C.text }}>${r.costPerPerson}</Text>
                    <Text style={{ fontSize: 8, color: C.muted, letterSpacing: 2, marginTop: 2 }}>PER PERSON</Text>
                  </View>
                  <View>
                    <Text style={{ fontSize: 14, fontWeight: '300', color: C.text }}>${r.estimatedTaxi}</Text>
                    <Text style={{ fontSize: 8, color: C.muted, letterSpacing: 2, marginTop: 2 }}>TRANSPORT</Text>
                  </View>
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 12, fontWeight: '300', color: C.gold }}>{r.priceLevel}</Text>
                  </View>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 14 }}>
                  {r.vibes.map((v, vi) => (
                    <View key={`${r.id}-${v}-${vi}`} style={{ borderWidth: 0.5, borderColor: C.gold + '40', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                      <Text style={{ fontSize: 8, fontWeight: '400', letterSpacing: 3, color: C.gold, textTransform: 'uppercase' }}>{v}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </FadeIn>
        ))}
      </View>
    </ScrollView>
  );
}

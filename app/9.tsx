import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, Sparkles } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 9: PASTEL KAWAII
 * Soft, playful, cute, bubbly
 * Bubblegum pink, lavender, mint green, bouncy animations, extremely rounded corners
 */

const C = {
  bg: '#FFF0F5',       // Very light pink background
  surface: '#FFFFFF',
  text: '#5D4037',     // Soft brown/purple instead of harsh black
  muted: '#A1887F',
  pink: '#FFB7B2',     // Bubblegum
  lavender: '#E2F0CB', // Wait, E2F0CB is a light green. Let's use a real lavender: '#E6E6FA'
  mint: '#B5EAD7',     // Mint green
  yellow: '#FFDAC1',   // Soft peach/yellow
  border: '#FFE4E1',
};

const VIBE_FILTERS = [
  { label: 'All', value: '', icon: Sparkles },
  { label: 'Cozy', value: 'cozy', icon: Coffee },
  { label: 'Lively', value: 'lively', icon: Music },
  { label: 'Romantic', value: 'romantic', icon: Heart },
  { label: 'Outdoor', value: 'outdoor', icon: Tent },
  { label: 'Family', value: 'family', icon: Users },
  { label: 'Casual', value: 'casual', icon: Utensils },
  { label: 'Upscale', value: 'upscale', icon: Wine },
];

function FloatingElement({ children, delay = 0 }: any) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: -8, duration: 2000, delay, useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: 2000, useNativeDriver: true }),
      ])
    ).start();
  }, []);
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

function BouncyPop({ children, delay = 0, style }: any) {
  const s = useRef(new Animated.Value(0.5)).current;
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(s, { toValue: 1, delay, friction: 4, tension: 120, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 400, delay, useNativeDriver: true }),
    ]).start();
  }, []);
  return <Animated.View style={[style, { opacity: o, transform: [{ scale: s }] }]}>{children}</Animated.View>;
}

export default function PastelKawaii() {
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
      {/* Header — Kawaii greeting */}
      <BouncyPop>
        <View style={{ paddingHorizontal: 24, paddingTop: 60, paddingBottom: 16, alignItems: 'center' }}>
          <FloatingElement>
            <Text style={{ fontSize: 44, marginBottom: 8 }}>🧸</Text>
          </FloatingElement>
          <Text style={{ fontSize: 32, fontWeight: '900', color: C.text, textAlign: 'center' }}>
            Harare Vibe! 🌸
          </Text>
          <Text style={{ fontSize: 16, fontWeight: '600', color: C.muted, marginTop: 4 }}>
            Let's find somewhere cute~
          </Text>
        </View>
      </BouncyPop>

      {/* Search — Super rounded pill */}
      <BouncyPop delay={100}>
        <View style={{ paddingHorizontal: 24, marginBottom: 20 }}>
          <View style={{
            flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface,
            borderRadius: 100, paddingHorizontal: 20, paddingVertical: 14,
            borderWidth: 3, borderColor: C.border,
            shadowColor: C.pink, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 5,
          }}>
            <Search size={22} color={C.pink} />
            <TextInput
              style={{ flex: 1, marginLeft: 12, fontSize: 16, color: C.text, fontWeight: '700' }}
              placeholder="Search spots ✨"
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>
      </BouncyPop>

      {/* Budget Slider */}
      <BouncyPop delay={150}>
        <View style={{ paddingHorizontal: 24, marginBottom: 24 }}>
          <View style={{
            backgroundColor: C.surface, borderRadius: 30, padding: 24,
            borderWidth: 3, borderColor: C.border,
            shadowColor: C.mint, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 4,
          }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: C.text }}>Budget 👛</Text>
              <View style={{ backgroundColor: C.pink, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6 }}>
                <Text style={{ fontSize: 20, fontWeight: '900', color: '#FFF' }}>${budget}</Text>
              </View>
            </View>
            <Slider
              minimumValue={5} maximumValue={50} step={1} value={budget}
              onValueChange={setBudget}
              minimumTrackTintColor={C.mint}
              maximumTrackTintColor={C.bg}
              thumbTintColor={C.pink}
              style={{ width: '100%', height: 36 }}
            />
          </View>
        </View>
      </BouncyPop>

      {/* Vibe Filters — Bubbly pills */}
      <BouncyPop delay={200}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12, marginBottom: 28 }}>
          {VIBE_FILTERS.map((vibe, i) => {
            const active = selectedVibe === vibe.value;
            const Icon = vibe.icon;
            const colors = [C.pink, '#E6E6FA', C.mint, C.yellow];
            const cColor = colors[i % colors.length];
            return (
              <Pressable
                key={vibe.value}
                onPress={() => setSelectedVibe(vibe.value)}
                style={{
                  paddingHorizontal: 18, paddingVertical: 12, borderRadius: 100,
                  backgroundColor: active ? cColor : C.surface,
                  borderWidth: 2, borderColor: active ? cColor : C.border,
                  flexDirection: 'row', alignItems: 'center', gap: 6,
                  shadowColor: cColor, shadowOffset: { width: 0, height: 4 }, shadowOpacity: active ? 0.3 : 0, shadowRadius: 8,
                }}
              >
                <Icon size={16} color={active ? C.text : C.muted} />
                <Text style={{ fontSize: 15, fontWeight: '800', color: active ? C.text : C.muted }}>{vibe.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </BouncyPop>

      {/* Trending Spots */}
      {trending.length > 0 && (
        <BouncyPop delay={250}>
          <View style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 20, fontWeight: '900', color: C.text, paddingHorizontal: 24, marginBottom: 16 }}>Popular today 💖</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 16 }}>
              {trending.map((r, i) => {
                const borderColors = [C.pink, C.mint, C.yellow, '#E6E6FA'];
                const bc = borderColors[i % borderColors.length];
                return (
                  <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)} style={{ width: 180 }}>
                    <View style={{
                      backgroundColor: C.surface, borderRadius: 32, padding: 8,
                      borderWidth: 3, borderColor: bc,
                    }}>
                      <Image source={{ uri: r.image }} style={{ width: '100%', height: 160, borderRadius: 24 }} contentFit="cover" />
                      <View style={{ padding: 12, alignItems: 'center' }}>
                        <Text style={{ fontSize: 16, fontWeight: '800', color: C.text, textAlign: 'center' }} numberOfLines={1}>{r.name}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                          <Star size={14} fill={C.yellow} color={C.yellow} />
                          <Text style={{ fontSize: 14, fontWeight: '900', color: C.text }}>{r.rating.toFixed(1)}</Text>
                        </View>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </BouncyPop>
      )}

      {/* Scan CTA — Squishy button */}
      <BouncyPop delay={300}>
        <Pressable onPress={() => router.push('/scan/capture')} style={{ marginHorizontal: 24, marginBottom: 32 }}>
          <View style={{
            backgroundColor: C.mint, borderRadius: 30, padding: 20,
            flexDirection: 'row', alignItems: 'center',
            shadowColor: C.mint, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 4,
          }}>
            <View style={{ backgroundColor: '#FFF', borderRadius: 24, padding: 14, marginRight: 16 }}>
              <ScanLine size={24} color={C.mint} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: C.text }}>Scan a Menu! 📸</Text>
              <Text style={{ fontSize: 14, fontWeight: '600', color: C.text, opacity: 0.8, marginTop: 2 }}>Magical price analysis~</Text>
            </View>
          </View>
        </Pressable>
      </BouncyPop>

      {/* All Spots — Soft rounded cards */}
      <View style={{ paddingHorizontal: 24 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: C.muted, marginBottom: 16 }}>
          {filtered.length} adorable spots found 💕
        </Text>

        {filtered.map((r, i) => (
          <BouncyPop key={r.id} delay={350 + i * 50}>
            <Pressable
              onPress={() => router.push(`/restaurant/${r.slug}`)}
              style={{
                marginBottom: 20, backgroundColor: C.surface, borderRadius: 32, padding: 12,
                flexDirection: 'row', gap: 16,
                borderWidth: 2, borderColor: '#FFF',
                shadowColor: C.pink, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 3,
              }}
            >
              <Image source={{ uri: r.image }} style={{ width: 110, height: 110, borderRadius: 24 }} contentFit="cover" />
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <Text style={{ fontSize: 18, fontWeight: '900', color: C.text, marginBottom: 4 }} numberOfLines={1}>{r.name}</Text>
                <Text style={{ fontSize: 13, fontWeight: '600', color: C.muted, marginBottom: 8 }}>📍 {r.location}</Text>
                
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <View style={{ backgroundColor: C.pink, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: '#FFF' }}>★ {r.rating.toFixed(1)}</Text>
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: C.text }}>${r.costPerPerson}</Text>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
                  {r.vibes.map((v, vi) => (
                    <Text key={`${r.id}-${v}-${vi}`} style={{ fontSize: 11, fontWeight: '700', color: C.mint, backgroundColor: C.mint + '30', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 }}>
                      #{v}
                    </Text>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </BouncyPop>
        ))}
      </View>
    </ScrollView>
  );
}

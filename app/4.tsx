import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, Leaf, MapPin } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 4: DESERT SANDSTONE
 * Warm earthy organic aesthetic — safari/nature lodge dining guide
 * Sand bg, terracotta accent, olive green secondary, charcoal text, soft organic curves
 */

const C = {
  bg: '#F2E8D5',
  surface: '#EDE0CB',
  card: '#FFFFFF',
  text: '#2C2C2C',
  muted: '#8B7D6B',
  terracotta: '#C75B39',
  olive: '#3D5A3B',
  oliveLight: '#5A7A58',
  warmGray: '#A89A88',
  cream: '#FFF8F0',
};

const VIBE_FILTERS = [
  { label: 'All Vibes', value: '', icon: Flame },
  { label: 'Cozy', value: 'cozy', icon: Coffee },
  { label: 'Lively', value: 'lively', icon: Music },
  { label: 'Romantic', value: 'romantic', icon: Heart },
  { label: 'Outdoor', value: 'outdoor', icon: Tent },
  { label: 'Family', value: 'family', icon: Users },
  { label: 'Casual', value: 'casual', icon: Utensils },
  { label: 'Upscale', value: 'upscale', icon: Wine },
];

function SlideUp({ children, delay = 0, style }: any) {
  const y = useRef(new Animated.Value(30)).current;
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(y, { toValue: 0, delay, friction: 8, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 500, delay, useNativeDriver: true }),
    ]).start();
  }, []);
  return <Animated.View style={[style, { opacity: o, transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}

export default function DesertSandstone() {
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
        <ActivityIndicator size="large" color={C.terracotta} />
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header — organic, warm greeting */}
      <SlideUp>
        <View style={{ paddingHorizontal: 24, paddingTop: 64, paddingBottom: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Leaf size={16} color={C.olive} />
            <Text style={{ fontSize: 12, color: C.olive, fontWeight: '600', letterSpacing: 2, textTransform: 'uppercase' }}>
              Harare Dining
            </Text>
          </View>
          <Text style={{ fontSize: 34, fontWeight: '300', color: C.text, lineHeight: 40 }}>
            Discover your{'\n'}
            <Text style={{ fontWeight: '700', color: C.terracotta }}>perfect spot</Text>
          </Text>
          <Text style={{ fontSize: 14, color: C.muted, marginTop: 8, lineHeight: 20 }}>
            Curated restaurants and cafés across the city
          </Text>
        </View>
      </SlideUp>

      {/* Search — soft rounded, earthy */}
      <SlideUp delay={80}>
        <View style={{ paddingHorizontal: 24, marginTop: 16, marginBottom: 20 }}>
          <View style={{
            flexDirection: 'row', alignItems: 'center',
            backgroundColor: C.card, borderRadius: 16,
            paddingHorizontal: 16, paddingVertical: 14,
            shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
          }}>
            <Search size={18} color={C.warmGray} />
            <TextInput
              style={{ flex: 1, marginLeft: 12, fontSize: 15, color: C.text, fontWeight: '400' }}
              placeholder="Search places..."
              placeholderTextColor={C.warmGray}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>
      </SlideUp>

      {/* Budget  — warm card */}
      <SlideUp delay={120}>
        <View style={{ paddingHorizontal: 24, marginBottom: 24 }}>
          <View style={{
            backgroundColor: C.card, borderRadius: 20, padding: 20,
            shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
          }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: C.text }}>Budget per person</Text>
              <View style={{ backgroundColor: C.terracotta + '15', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 }}>
                <Text style={{ fontSize: 22, fontWeight: '700', color: C.terracotta }}>${budget}</Text>
              </View>
            </View>
            <Slider
              minimumValue={5} maximumValue={50} step={1} value={budget}
              onValueChange={setBudget}
              minimumTrackTintColor={C.terracotta}
              maximumTrackTintColor={C.surface}
              thumbTintColor={C.terracotta}
              style={{ width: '100%', height: 34 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
              <Text style={{ fontSize: 11, color: C.warmGray }}>$5</Text>
              <Text style={{ fontSize: 11, color: C.warmGray }}>$50+</Text>
            </View>
          </View>
        </View>
      </SlideUp>

      {/* Vibe Filters — organic leaf-shaped pills */}
      <SlideUp delay={160}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 8, marginBottom: 28 }}>
          {VIBE_FILTERS.map(vibe => {
            const active = selectedVibe === vibe.value;
            const Icon = vibe.icon;
            return (
              <Pressable
                key={vibe.value}
                onPress={() => setSelectedVibe(vibe.value)}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 6,
                  paddingHorizontal: 16, paddingVertical: 10,
                  borderRadius: 20,
                  backgroundColor: active ? C.olive : C.card,
                  shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
                }}
              >
                <Icon size={14} color={active ? '#FFF' : C.warmGray} />
                <Text style={{ fontSize: 13, fontWeight: active ? '700' : '500', color: active ? '#FFF' : C.text }}>{vibe.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </SlideUp>

      {/* Trending — warm-toned horizontal */}
      {trending.length > 0 && (
        <SlideUp delay={200}>
          <View style={{ marginBottom: 28 }}>
            <View style={{ paddingHorizontal: 24, marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 4, height: 20, backgroundColor: C.terracotta, borderRadius: 2 }} />
              <Text style={{ fontSize: 18, fontWeight: '600', color: C.text }}>Popular picks</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 14 }}>
              {trending.map((r) => (
                <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)}
                  style={{ width: 200 }}>
                  <View style={{
                    borderRadius: 18, overflow: 'hidden', backgroundColor: C.card,
                    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.08, shadowRadius: 12, elevation: 3,
                  }}>
                    <Image source={{ uri: r.image }} style={{ width: '100%', height: 130 }} contentFit="cover" />
                    <View style={{ padding: 14 }}>
                      <Text style={{ fontSize: 14, fontWeight: '600', color: C.text }} numberOfLines={1}>{r.name}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                        <MapPin size={11} color={C.warmGray} />
                        <Text style={{ fontSize: 11, color: C.muted }} numberOfLines={1}>{r.location}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                        <View style={{ backgroundColor: C.terracotta + '15', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: C.terracotta }}>{r.rating.toFixed(1)}</Text>
                        </View>
                        <Text style={{ fontSize: 12, color: C.muted }}>{r.priceLevel}</Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </SlideUp>
      )}

      {/* Scan CTA — warm terracotta */}
      <SlideUp delay={250}>
        <Pressable onPress={() => router.push('/scan/capture')} style={{
          marginHorizontal: 24, marginBottom: 28,
          backgroundColor: C.terracotta, borderRadius: 18,
          padding: 18, flexDirection: 'row', alignItems: 'center',
          shadowColor: C.terracotta, shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.3, shadowRadius: 12, elevation: 4,
        }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 14, padding: 10, marginRight: 14 }}>
            <ScanLine size={22} color={C.terracotta} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#FFF' }}>Scan a Menu</Text>
            <Text style={{ fontSize: 12, color: '#FFF', opacity: 0.8, marginTop: 2 }}>Capture & analyze instantly</Text>
          </View>
          <ArrowRight size={20} color="#FFF" />
        </Pressable>
      </SlideUp>

      {/* All Spots — clean cards with warm shadows */}
      <View style={{ paddingHorizontal: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 16 }}>
          <Text style={{ fontSize: 22, fontWeight: '600', color: C.text }}>{filtered.length}</Text>
          <Text style={{ fontSize: 14, color: C.muted }}>places to explore</Text>
        </View>

        {filtered.map((r, i) => (
          <SlideUp key={r.id} delay={300 + i * 50}>
            <Pressable
              onPress={() => router.push(`/restaurant/${r.slug}`)}
              style={{
                marginBottom: 16, borderRadius: 18, overflow: 'hidden', backgroundColor: C.card,
                shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
              }}
            >
              <Image source={{ uri: r.image }} style={{ width: '100%', height: 180 }} contentFit="cover" />
              <View style={{ padding: 18 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 18, fontWeight: '600', color: C.text }} numberOfLines={1}>{r.name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                      <MapPin size={12} color={C.warmGray} />
                      <Text style={{ fontSize: 12, color: C.muted }}>{r.location}</Text>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Star size={14} color={C.terracotta} fill={C.terracotta} />
                      <Text style={{ fontSize: 16, fontWeight: '700', color: C.terracotta }}>{r.rating.toFixed(1)}</Text>
                    </View>
                    <Text style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{r.priceLevel}</Text>
                  </View>
                </View>

                <View style={{ height: 1, backgroundColor: C.surface, marginVertical: 14 }} />

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
                  <View>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: C.olive }}>${r.costPerPerson}</Text>
                    <Text style={{ fontSize: 10, color: C.muted }}>per person</Text>
                  </View>
                  <View>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: C.text }}>${r.estimatedTaxi}</Text>
                    <Text style={{ fontSize: 10, color: C.muted }}>taxi fare</Text>
                  </View>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 12 }}>
                  {r.vibes.map((v, vi) => (
                    <View key={`${r.id}-${v}-${vi}`} style={{
                      backgroundColor: C.olive + '12', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14,
                    }}>
                      <Text style={{ fontSize: 11, fontWeight: '600', color: C.olive, textTransform: 'capitalize' }}>{v}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </SlideUp>
        ))}
      </View>
    </ScrollView>
  );
}

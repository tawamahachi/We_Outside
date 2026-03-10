import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, Compass } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 6: FROSTED GLASSMORPHISM
 * Sleek, modern, iOS-inspired aesthetic
 * "Glass" cards (semi-transparent white with light borders) over a colorful abstract background
 */

const C = {
  bg: '#121212', // Fallback
  glassBg: 'rgba(255, 255, 255, 0.08)',
  glassBorder: 'rgba(255, 255, 255, 0.15)',
  glassHighlight: 'rgba(255, 255, 255, 0.25)',
  text: '#FFFFFF',
  muted: 'rgba(255, 255, 255, 0.6)',
  accent: '#A855F7', // Purple accent
  accentSecondary: '#3B82F6', // Blue accent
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

function GlassCard({ children, style }: any) {
  return (
    <View style={[{
      backgroundColor: C.glassBg,
      borderColor: C.glassBorder,
      borderWidth: 1,
      borderRadius: 24,
      overflow: 'hidden',
    }, style]}>
      {children}
    </View>
  );
}

function FloatingBackground() {
  const anim1 = useRef(new Animated.Value(0)).current;
  const anim2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(anim1, { toValue: 1, duration: 10000, useNativeDriver: false }),
        Animated.timing(anim1, { toValue: 0, duration: 10000, useNativeDriver: false })
      ])
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(anim2, { toValue: 1, duration: 8000, useNativeDriver: false }),
        Animated.timing(anim2, { toValue: 0, duration: 8000, useNativeDriver: false })
      ])
    ).start();
  }, []);

  const top1 = anim1.interpolate({ inputRange: [0, 1], outputRange: ['-10%', '10%'] });
  const left1 = anim1.interpolate({ inputRange: [0, 1], outputRange: ['-20%', '20%'] });
  const top2 = anim2.interpolate({ inputRange: [0, 1], outputRange: ['80%', '60%'] });
  const right2 = anim2.interpolate({ inputRange: [0, 1], outputRange: ['-10%', '30%'] });

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0f172a', zIndex: -1 }}>
      <Animated.View style={{
        position: 'absolute', width: 400, height: 400, borderRadius: 200,
        backgroundColor: '#c026d3', opacity: 0.3, top: top1, left: left1,
        transform: [{ scale: 1.5 }]
      }} />
      <Animated.View style={{
        position: 'absolute', width: 400, height: 400, borderRadius: 200,
        backgroundColor: '#3b82f6', opacity: 0.3, top: top2, right: right2,
        transform: [{ scale: 1.5 }]
      }} />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.4)' }} />
    </View>
  );
}

function SmoothSlideIn({ children, delay = 0 }: any) {
  const y = useRef(new Animated.Value(20)).current;
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: 600, delay, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 600, delay, useNativeDriver: true }),
    ]).start();
  }, []);
  return <Animated.View style={{ opacity: o, transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

export default function FrostedGlassmorphism() {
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
      <View style={{ flex: 1, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={C.text} />
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <View style={{ flex: 1 }}>
      <FloatingBackground />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
        
        {/* Header */}
        <SmoothSlideIn>
          <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20 }}>
            <Text style={{ fontSize: 13, color: C.muted, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' }}>Discover</Text>
            <Text style={{ fontSize: 36, fontWeight: '700', color: C.text, marginTop: 4, letterSpacing: -0.5 }}>Harare Vibe</Text>
          </View>
        </SmoothSlideIn>

        {/* Search */}
        <SmoothSlideIn delay={100}>
          <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
            <GlassCard style={{ paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center' }}>
              <Search size={18} color={C.muted} />
              <TextInput
                style={{ flex: 1, marginLeft: 12, fontSize: 16, color: C.text, fontWeight: '400' }}
                placeholder="Search experiences..."
                placeholderTextColor={C.muted}
                value={search}
                onChangeText={setSearch}
              />
            </GlassCard>
          </View>
        </SmoothSlideIn>

        {/* Budget Slider */}
        <SmoothSlideIn delay={150}>
          <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
            <GlassCard style={{ padding: 20 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={{ fontSize: 15, fontWeight: '500', color: C.text }}>Budget / Person</Text>
                <Text style={{ fontSize: 20, fontWeight: '700', color: C.text }}>${budget}</Text>
              </View>
              <Slider
                minimumValue={5} maximumValue={50} step={1} value={budget}
                onValueChange={setBudget}
                minimumTrackTintColor={C.text}
                maximumTrackTintColor={C.glassBorder}
                thumbTintColor={C.text}
                style={{ width: '100%', height: 30 }}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={{ fontSize: 12, color: C.muted }}>$5</Text>
                <Text style={{ fontSize: 12, color: C.muted }}>$50+</Text>
              </View>
            </GlassCard>
          </View>
        </SmoothSlideIn>

        {/* Vibe Filters */}
        <SmoothSlideIn delay={200}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 10, marginBottom: 30 }}>
            {VIBE_FILTERS.map(vibe => {
              const active = selectedVibe === vibe.value;
              const Icon = vibe.icon;
              return (
                <Pressable
                  key={vibe.value}
                  onPress={() => setSelectedVibe(vibe.value)}
                >
                  <GlassCard style={{
                    paddingHorizontal: 16, paddingVertical: 10,
                    flexDirection: 'row', alignItems: 'center', gap: 6,
                    backgroundColor: active ? C.glassHighlight : C.glassBg,
                    borderColor: active ? 'rgba(255,255,255,0.4)' : C.glassBorder,
                  }}>
                    <Icon size={14} color={C.text} />
                    <Text style={{ fontSize: 13, fontWeight: active ? '600' : '400', color: C.text }}>{vibe.label}</Text>
                  </GlassCard>
                </Pressable>
              );
            })}
          </ScrollView>
        </SmoothSlideIn>

        {/* Trending */}
        {trending.length > 0 && (
          <SmoothSlideIn delay={250}>
            <View style={{ marginBottom: 30 }}>
              <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
                <Text style={{ fontSize: 20, fontWeight: '600', color: C.text }}>Trending Spots</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}>
                {trending.map((r) => (
                  <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)} style={{ width: 240 }}>
                    <GlassCard>
                      <Image source={{ uri: r.image }} style={{ width: '100%', height: 140 }} contentFit="cover" />
                      <View style={{ padding: 16 }}>
                        <Text style={{ fontSize: 16, fontWeight: '600', color: C.text }} numberOfLines={1}>{r.name}</Text>
                        <Text style={{ fontSize: 13, color: C.muted, marginTop: 4 }} numberOfLines={1}>{r.location}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Star size={14} color={C.text} fill={C.text} />
                            <Text style={{ fontSize: 14, fontWeight: '600', color: C.text }}>{r.rating.toFixed(1)}</Text>
                          </View>
                          <Text style={{ fontSize: 13, color: C.muted, fontWeight: '500' }}>{r.priceLevel}</Text>
                        </View>
                      </View>
                    </GlassCard>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </SmoothSlideIn>
        )}

        {/* Scan CTA */}
        <SmoothSlideIn delay={300}>
          <Pressable onPress={() => router.push('/scan/capture')} style={{ marginHorizontal: 20, marginBottom: 30 }}>
            <GlassCard style={{ padding: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.15)' }}>
              <View style={{ backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 16, padding: 12, marginRight: 16 }}>
                <ScanLine size={24} color={C.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: C.text }}>Scan Restaurant Menu</Text>
                <Text style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>Instantly analyze prices & vibe</Text>
              </View>
              <ArrowRight size={20} color={C.muted} />
            </GlassCard>
          </Pressable>
        </SmoothSlideIn>

        {/* All Spots */}
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={{ fontSize: 20, fontWeight: '600', color: C.text, marginBottom: 16 }}>
            {filtered.length} Results
          </Text>

          {filtered.map((r, i) => (
            <SmoothSlideIn key={r.id} delay={350 + i * 50}>
              <Pressable
                onPress={() => router.push(`/restaurant/${r.slug}`)}
                style={{ marginBottom: 16 }}
              >
                <GlassCard>
                  <View style={{ padding: 16, flexDirection: 'row', gap: 16 }}>
                    <Image source={{ uri: r.image }} style={{ width: 100, height: 100, borderRadius: 16 }} contentFit="cover" />
                    <View style={{ flex: 1, justifyContent: 'space-between' }}>
                      <View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <Text style={{ fontSize: 16, fontWeight: '600', color: C.text, flex: 1 }} numberOfLines={1}>{r.name}</Text>
                          <Text style={{ fontSize: 13, color: C.text, fontWeight: '500' }}>★ {r.rating.toFixed(1)}</Text>
                        </View>
                        <Text style={{ fontSize: 13, color: C.muted, marginTop: 2 }} numberOfLines={1}>{r.location}</Text>
                      </View>
                      
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                        <Text style={{ fontSize: 13, color: C.text, fontWeight: '500' }}>${r.costPerPerson} <Text style={{ color: C.muted, fontWeight: '400' }}>/pp</Text></Text>
                        <Text style={{ fontSize: 13, color: C.text, fontWeight: '500' }}>{r.priceLevel}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={{ paddingHorizontal: 16, paddingBottom: 16, flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {r.vibes.map((v, vi) => (
                      <View key={`${r.id}-${v}-${vi}`} style={{
                        backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
                      }}>
                        <Text style={{ fontSize: 11, color: C.text, textTransform: 'capitalize' }}>{v}</Text>
                      </View>
                    ))}
                  </View>
                </GlassCard>
              </Pressable>
            </SmoothSlideIn>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

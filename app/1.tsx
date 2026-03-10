import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, ChevronRight } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 1: BRUTALIST EDITORIAL
 * Inspired by raw newspaper/magazine design
 * Cream bg, black type, red accent, thick borders, no rounding, oversized headlines
 */

const C = {
  bg: '#FAF3E0',
  surface: '#FFFFFF',
  text: '#111111',
  muted: '#6B6B6B',
  accent: '#E63946',
  border: '#111111',
  highlight: '#FFC857',
};

const VIBE_FILTERS = [
  { label: 'ALL', value: '', icon: Flame },
  { label: 'COZY', value: 'cozy', icon: Coffee },
  { label: 'LIVELY', value: 'lively', icon: Music },
  { label: 'ROMANTIC', value: 'romantic', icon: Heart },
  { label: 'OUTDOOR', value: 'outdoor', icon: Tent },
  { label: 'FAMILY', value: 'family', icon: Users },
  { label: 'CASUAL', value: 'casual', icon: Utensils },
  { label: 'UPSCALE', value: 'upscale', icon: Wine },
];

function FadeInView({ children, delay = 0, style }: any) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, delay, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 500, delay, useNativeDriver: true }),
    ]).start();
  }, []);
  return <Animated.View style={[style, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>{children}</Animated.View>;
}

export default function BrutalistEditorial() {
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
        <ActivityIndicator size="large" color={C.accent} />
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 80 }}>
      {/* Masthead */}
      <FadeInView>
        <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 8, borderBottomWidth: 4, borderBottomColor: C.border }}>
          <Text style={{ fontSize: 14, fontWeight: '400', color: C.muted, letterSpacing: 6, textTransform: 'uppercase' }}>
            ISSUE NO. 01 — HARARE
          </Text>
          <Text style={{ fontSize: 52, fontWeight: '900', color: C.text, letterSpacing: -3, lineHeight: 52, marginTop: 4 }}>
            THE{'\n'}VIBE{'\n'}GUIDE
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8 }}>
            <Text style={{ fontSize: 11, color: C.muted, letterSpacing: 2, textTransform: 'uppercase' }}>Pamberi ne enjoyment 🇿🇼</Text>
            <Text style={{ fontSize: 11, color: C.accent, fontWeight: '700', letterSpacing: 2 }}>EST. 2026</Text>
          </View>
        </View>
      </FadeInView>

      {/* Search — raw input */}
      <FadeInView delay={100}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Search size={16} color={C.muted} />
            <TextInput
              style={{ flex: 1, marginLeft: 10, fontSize: 14, color: C.text, fontWeight: '500' }}
              placeholder="SEARCH SPOTS..."
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>
      </FadeInView>

      {/* Budget — editorial style */}
      <FadeInView delay={150}>
        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
          <View style={{ borderWidth: 2, borderColor: C.border, padding: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: C.text, letterSpacing: 3, textTransform: 'uppercase' }}>
                BUDGET CAP
              </Text>
              <Text style={{ fontSize: 36, fontWeight: '900', color: C.accent }}>${budget}</Text>
            </View>
            <Slider
              minimumValue={5} maximumValue={50} step={1} value={budget}
              onValueChange={setBudget}
              minimumTrackTintColor={C.accent}
              maximumTrackTintColor="#DDD"
              thumbTintColor={C.text}
              style={{ width: '100%', height: 30 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
              <Text style={{ fontSize: 10, color: C.muted, letterSpacing: 2 }}>$5</Text>
              <Text style={{ fontSize: 10, color: C.muted, letterSpacing: 2 }}>$50+</Text>
            </View>
          </View>
        </View>
      </FadeInView>

      {/* Vibe Filters — pill row with underline style */}
      <FadeInView delay={200}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 24 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 0 }}>
          {VIBE_FILTERS.map(vibe => {
            const active = selectedVibe === vibe.value;
            return (
              <Pressable
                key={vibe.value}
                onPress={() => setSelectedVibe(vibe.value)}
                style={{
                  paddingHorizontal: 16, paddingVertical: 8,
                  borderWidth: 2, borderColor: C.border,
                  backgroundColor: active ? C.text : 'transparent',
                  marginRight: -2,
                }}
              >
                <Text style={{
                  fontSize: 10, fontWeight: '800', letterSpacing: 2,
                  color: active ? C.bg : C.text,
                }}>{vibe.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </FadeInView>

      {/* Trending — horizontal strip with thick borders */}
      {trending.length > 0 && (
        <FadeInView delay={250}>
          <View style={{ marginBottom: 28 }}>
            <View style={{ paddingHorizontal: 20, marginBottom: 12, flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 12, height: 12, backgroundColor: C.accent, marginRight: 8 }} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: C.text, letterSpacing: 3, textTransform: 'uppercase' }}>
                TRENDING NOW
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}>
              {trending.map((r, i) => (
                <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)}
                  style={{ width: 200, borderWidth: 2, borderColor: C.border }}>
                  <Image source={{ uri: r.image }} style={{ width: '100%', height: 130 }} contentFit="cover" />
                  <View style={{ padding: 12, borderTopWidth: 2, borderTopColor: C.border }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: C.text, textTransform: 'uppercase' }} numberOfLines={1}>{r.name}</Text>
                    <Text style={{ fontSize: 11, color: C.muted, marginTop: 2 }} numberOfLines={1}>{r.location}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                      <Text style={{ fontSize: 18, fontWeight: '900', color: C.accent }}>{r.rating.toFixed(1)}</Text>
                      <Text style={{ fontSize: 10, color: C.muted, letterSpacing: 1 }}>{r.priceLevel}</Text>
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </FadeInView>
      )}

      {/* Scan CTA — bold editorial banner */}
      <FadeInView delay={300}>
        <Pressable onPress={() => router.push('/scan/capture')} style={{ marginHorizontal: 20, marginBottom: 28, backgroundColor: C.accent, padding: 20, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ backgroundColor: C.bg, padding: 10, marginRight: 14 }}>
            <ScanLine size={24} color={C.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: '#FFF', textTransform: 'uppercase', letterSpacing: 1 }}>SCAN A MENU</Text>
            <Text style={{ fontSize: 11, color: '#FFF', opacity: 0.8, marginTop: 2 }}>Snap → Analyze → Save</Text>
          </View>
          <ArrowRight size={24} color="#FFF" />
        </Pressable>
      </FadeInView>

      {/* All Spots — editorial cards */}
      <View style={{ paddingHorizontal: 20 }}>
        <View style={{ borderTopWidth: 4, borderTopColor: C.border, paddingTop: 16, marginBottom: 16 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 3, color: C.text, textTransform: 'uppercase' }}>
            {filtered.length} LISTINGS
          </Text>
        </View>

        {filtered.map((r, i) => (
          <FadeInView key={r.id} delay={350 + i * 50}>
            <Pressable
              onPress={() => router.push(`/restaurant/${r.slug}`)}
              style={{ borderWidth: 2, borderColor: C.border, marginBottom: 16 }}
            >
              <Image source={{ uri: r.image }} style={{ width: '100%', height: 180 }} contentFit="cover" />
              <View style={{ padding: 16, borderTopWidth: 2, borderTopColor: C.border }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 18, fontWeight: '900', color: C.text, textTransform: 'uppercase', letterSpacing: 0.5 }} numberOfLines={1}>{r.name}</Text>
                    <Text style={{ fontSize: 11, color: C.muted, marginTop: 4, letterSpacing: 1 }}>{r.location}</Text>
                  </View>
                  <View style={{ backgroundColor: C.text, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ fontSize: 14, fontWeight: '900', color: C.bg }}>{r.priceLevel}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#DDD' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                    <Text style={{ fontSize: 24, fontWeight: '900', color: C.accent }}>{r.rating.toFixed(1)}</Text>
                    <Text style={{ fontSize: 9, color: C.muted, letterSpacing: 1 }}>RATING</Text>
                  </View>
                  <View style={{ width: 1, height: 20, backgroundColor: '#DDD' }} />
                  <View>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: C.text }}>${r.costPerPerson}</Text>
                    <Text style={{ fontSize: 9, color: C.muted, letterSpacing: 1 }}>PER HEAD</Text>
                  </View>
                  <View style={{ width: 1, height: 20, backgroundColor: '#DDD' }} />
                  <View>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: C.text }}>${r.estimatedTaxi}</Text>
                    <Text style={{ fontSize: 9, color: C.muted, letterSpacing: 1 }}>TAXI</Text>
                  </View>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
                  {r.vibes.map((v, vi) => (
                    <View key={`${r.id}-${v}-${vi}`} style={{ borderWidth: 1, borderColor: C.border, paddingHorizontal: 8, paddingVertical: 3 }}>
                      <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 2, color: C.text, textTransform: 'uppercase' }}>{v}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </FadeInView>
        ))}
      </View>
    </ScrollView>
  );
}

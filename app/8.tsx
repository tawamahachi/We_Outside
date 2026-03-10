import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, BookOpen, Map as MapIcon, Compass } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 8: VINTAGE JOURNAL
 * Nostalgic, tactile, explorer's field guide
 * Sepia/parchment bg, ink black, muted sage, traditional serif mixed with typewriter fonts
 */

const C = {
  bg: '#F4ECD8',
  surface: '#EBE0C5',
  card: '#FAF6EF',
  text: '#2B2B2B',
  muted: '#7A756D',
  sage: '#75816B',
  rust: '#A85A4E',
  border: '#4A4641',
  ink: '#1A1A1A',
};

const VIBE_FILTERS = [
  { label: 'All Entries', value: '', icon: BookOpen },
  { label: 'Cozy', value: 'cozy', icon: Coffee },
  { label: 'Lively', value: 'lively', icon: Music },
  { label: 'Romantic', value: 'romantic', icon: Heart },
  { label: 'Outdoor', value: 'outdoor', icon: Tent },
  { label: 'Family', value: 'family', icon: Users },
  { label: 'Casual', value: 'casual', icon: Utensils },
  { label: 'Upscale', value: 'upscale', icon: Wine },
];

function SepiaImage({ source, style }: any) {
  // Simulating a sepia overlay via absolute positioning
  return (
    <View style={style}>
      <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="cover" />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#D4A373', opacity: 0.2, mixBlendMode: 'multiply' as any }} />
    </View>
  );
}

function VintageLine() {
  return (
    <View style={{ marginVertical: 16 }}>
      <View style={{ height: 1, backgroundColor: C.border, marginBottom: 2 }} />
      <View style={{ height: 3, backgroundColor: C.border }} />
    </View>
  );
}

function FadeIn({ children, delay = 0, style }: any) {
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(o, { toValue: 1, duration: 800, delay, useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[style, { opacity: o }]}>{children}</Animated.View>;
}

export default function VintageJournal() {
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
        <ActivityIndicator size="large" color={C.rust} />
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header — Journal Title */}
      <FadeIn>
        <View style={{ paddingHorizontal: 24, paddingTop: 60, paddingBottom: 16, alignItems: 'center' }}>
          <Compass size={32} color={C.ink} style={{ marginBottom: 12 }} />
          <Text style={{ fontSize: 13, color: C.muted, textTransform: 'uppercase', letterSpacing: 4, fontFamily: 'serif' }}>
            Volume I. — 2026
          </Text>
          <Text style={{ fontSize: 42, color: C.ink, fontFamily: 'serif', marginTop: 8, letterSpacing: -1 }}>
            Harare Guide
          </Text>
          <Text style={{ fontSize: 14, color: C.rust, fontFamily: 'serif', fontStyle: 'italic', marginTop: 12 }}>
            A catalog of fine establishments
          </Text>
        </View>
      </FadeIn>

      <View style={{ paddingHorizontal: 24 }}><VintageLine /></View>

      {/* Search — Handwritten/Typewriter feel */}
      <FadeIn delay={100}>
        <View style={{ paddingHorizontal: 24, marginBottom: 20 }}>
          <View style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 16, color: C.muted, fontFamily: 'serif', fontStyle: 'italic', marginRight: 12 }}>Search:</Text>
            <TextInput
              style={{ flex: 1, fontSize: 18, color: C.ink, fontFamily: 'serif' }}
              placeholder="e.g., Pariah State..."
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>
      </FadeIn>

      {/* Budget Slider */}
      <FadeIn delay={150}>
        <View style={{ paddingHorizontal: 24, marginBottom: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
            <Text style={{ fontSize: 14, color: C.rust, fontFamily: 'serif', fontStyle: 'italic' }}>Maximum allowance for dining:</Text>
            <Text style={{ fontSize: 24, color: C.ink, fontFamily: 'serif' }}>${budget}</Text>
          </View>
          <Slider
            minimumValue={5} maximumValue={50} step={1} value={budget}
            onValueChange={setBudget}
            minimumTrackTintColor={C.ink}
            maximumTrackTintColor={C.surface}
            thumbTintColor={C.rust}
            style={{ width: '100%', height: 30 }}
          />
        </View>
      </FadeIn>

      {/* Vibe Filters */}
      <FadeIn delay={200}>
        <View style={{ paddingHorizontal: 24, marginBottom: 24 }}>
          <Text style={{ fontSize: 12, color: C.muted, textTransform: 'uppercase', letterSpacing: 3, marginBottom: 12, fontFamily: 'serif' }}>Classification</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {VIBE_FILTERS.map(vibe => {
              const active = selectedVibe === vibe.value;
              return (
                <Pressable
                  key={vibe.value}
                  onPress={() => setSelectedVibe(vibe.value)}
                  style={{
                    paddingHorizontal: 14, paddingVertical: 8,
                    borderWidth: 1, borderColor: active ? C.ink : C.border,
                    backgroundColor: active ? C.ink : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 13, color: active ? C.card : C.ink, fontFamily: 'serif' }}>{vibe.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </FadeIn>

      {/* Scan CTA — Book Bookmark */}
      <FadeIn delay={250}>
        <Pressable onPress={() => router.push('/scan/capture')} style={{ marginHorizontal: 24, marginBottom: 32 }}>
          <View style={{
            backgroundColor: C.sage, padding: 20, flexDirection: 'row', alignItems: 'center',
            borderWidth: 1, borderColor: C.ink,
          }}>
            <ScanLine size={24} color={C.card} style={{ marginRight: 16 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, color: C.card, fontFamily: 'serif' }}>Archive a Menu</Text>
              <Text style={{ fontSize: 13, color: C.card, opacity: 0.8, fontFamily: 'serif', fontStyle: 'italic', marginTop: 4 }}>Add it to the registry</Text>
            </View>
          </View>
        </Pressable>
      </FadeIn>

      <View style={{ paddingHorizontal: 24 }}><VintageLine /></View>

      {/* Trending / Notable Mentions */}
      {trending.length > 0 && (
        <FadeIn delay={300}>
          <View style={{ paddingHorizontal: 24, marginBottom: 32 }}>
            <Text style={{ fontSize: 18, color: C.rust, fontFamily: 'serif', fontStyle: 'italic', marginBottom: 16, textAlign: 'center' }}>Notable Mentions</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>
              {trending.map((r) => (
                <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)} style={{ width: 160 }}>
                  <View style={{ padding: 8, backgroundColor: C.card, borderWidth: 1, borderColor: C.border }}>
                    <SepiaImage source={{ uri: r.image }} style={{ width: '100%', height: 160, marginBottom: 12, borderWidth: 1, borderColor: C.border }} />
                    <Text style={{ fontSize: 15, color: C.ink, fontFamily: 'serif', textAlign: 'center' }} numberOfLines={1}>{r.name}</Text>
                    <Text style={{ fontSize: 12, color: C.muted, fontFamily: 'serif', fontStyle: 'italic', textAlign: 'center', marginTop: 4 }}>{r.location}</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <View style={{ paddingHorizontal: 24 }}><VintageLine /></View>
        </FadeIn>
      )}

      {/* Listings */}
      <View style={{ paddingHorizontal: 24 }}>
        <Text style={{ fontSize: 14, color: C.muted, fontFamily: 'serif', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 20 }}>
          Index — {filtered.length} Entries
        </Text>

        {filtered.map((r, i) => (
          <FadeIn key={r.id} delay={350 + i * 50}>
            <Pressable
              onPress={() => router.push(`/restaurant/${r.slug}`)}
              style={{ paddingBottom: 24, marginBottom: 24, borderBottomWidth: 1, borderBottomColor: C.border, borderStyle: 'dashed' }}
            >
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <View style={{ width: 100, height: 120, padding: 4, backgroundColor: C.card, borderWidth: 1, borderColor: C.border }}>
                    <SepiaImage source={{ uri: r.image }} style={{ width: '100%', height: '100%' }} />
                </View>

                <View style={{ flex: 1, justifyContent: 'space-between' }}>
                  <View>
                    <Text style={{ fontSize: 20, color: C.ink, fontFamily: 'serif' }} numberOfLines={2}>{r.name}</Text>
                    <Text style={{ fontSize: 13, color: C.muted, fontFamily: 'serif', fontStyle: 'italic', marginTop: 4 }}>{r.location}</Text>
                  </View>
                  
                  <View style={{ marginTop: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 }}>
                      <Text style={{ fontSize: 14, color: C.rust, fontFamily: 'serif' }}>Rating: {r.rating.toFixed(1)}/5</Text>
                      <Text style={{ fontSize: 14, color: C.ink, fontFamily: 'serif' }}>Class: {r.priceLevel}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                      {r.vibes.map((v, vi) => (
                        <Text key={`${r.id}-${v}-${vi}`} style={{ fontSize: 12, color: C.sage, fontFamily: 'serif', fontStyle: 'italic' }}>
                          {v}{vi < r.vibes.length - 1 ? ',' : ''}
                        </Text>
                      ))}
                    </View>
                  </View>
                </View>
              </View>
            </Pressable>
          </FadeIn>
        ))}
      </View>
    </ScrollView>
  );
}

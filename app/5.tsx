import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, Zap, Target, Trophy, Gamepad2, Leaf, Beef, Sun, Landmark, Globe, Drumstick, Fish, MapPin, Briefcase, Moon, Salad, Beer, Flower2 } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 5: RETRO ARCADE
 * 8-bit gaming nostalgia, neon synthwave, pixelated borders
 * Dark navy bg, neon green, magenta, electric blue
 */

const C = {
  bg: '#0D0D2B',
  surface: '#151540',
  card: '#1A1A50',
  text: '#E0E0FF',
  muted: '#6A6A9F',
  neonGreen: '#39FF14',
  magenta: '#FF007A',
  blue: '#00D4FF',
  yellow: '#FFE600',
  border: '#2A2A6A',
};

const VIBE_FILTERS = [
  // ── Core ──────────────────────────────────────────────
  { label: '> ALL',          value: '',                        icon: Flame },
  { label: '> COZY',         value: 'cozy',                    icon: Coffee },
  { label: '> LIVELY',       value: 'lively',                  icon: Music },
  { label: '> ROMANCE',      value: 'romantic',                icon: Heart },
  { label: '> OUTDOOR',      value: 'outdoor',                 icon: Tent },
  { label: '> FAMILY',       value: 'family',                  icon: Users },
  { label: '> CASUAL',       value: 'casual',                  icon: Utensils },
  { label: '> UPSCALE',      value: 'upscale',                 icon: Wine },
  // ── 🌍 Cuisine ────────────────────────────────────────
  { label: '> ZIM',          value: 'traditional zimbabwean',  icon: Globe },
  { label: '> AFRO-FUSION',  value: 'afro-fusion',            icon: Star },
  { label: '> PORTUGUESE',   value: 'portuguese / mozambican', icon: Landmark },
  { label: '> BRAAI',        value: 'braai / shisa nyama',     icon: Flame },
  { label: '> SUSHI',        value: 'sushi & japanese',        icon: Fish },
  { label: '> STEAKHOUSE',   value: 'steakhouse',              icon: Beef },
  { label: '> GREEK',        value: 'mediterranean / greek',   icon: Sun },
  { label: '> INDIAN',       value: 'indian',                  icon: Drumstick },
  { label: '> THAI',         value: 'thai',                    icon: Leaf },
  { label: '> CHINESE',      value: 'chinese',                 icon: Star },
  // ── 🏛️ Setting ────────────────────────────────────────
  { label: '> GARDEN',       value: 'garden setting',          icon: Flower2 },
  { label: '> OPEN AIR',     value: 'open air',                icon: Sun },
  { label: '> FINE DINING',  value: 'fine dining',             icon: Wine },
  { label: '> PUB & GRILL',  value: 'pub & grill',             icon: Beer },
  { label: '> LIVE MUSIC',   value: 'live music',              icon: Music },
  // ── 🥗 Lifestyle ──────────────────────────────────────
  { label: '> VEGAN',        value: 'vegetarian / vegan friendly', icon: Salad },
  { label: '> HALAL',        value: 'halal',                   icon: Leaf },
  { label: '> HEALTH FOOD',  value: 'health food',             icon: Leaf },
  { label: '> BIZ LUNCH',    value: 'business lunch',          icon: Briefcase },
  // ── 📍 Neighborhoods ──────────────────────────────────
  { label: '> SAM LEVY\'S',  value: 'sam levy\'s village',    icon: MapPin },
  { label: '> ARUNDEL',      value: 'arundel / mt pleasant',   icon: MapPin },
  { label: '> AVONDALE',     value: 'avondale / belgravia',    icon: MapPin },
  { label: '> HIGHLAND PK',  value: 'highland park / chisipite', icon: MapPin },
  { label: '> NEWLANDS',     value: 'newlands / eastlea',      icon: MapPin },
  // ── 💡 Intent ─────────────────────────────────────────
  { label: '> FAM OUTING',   value: 'family outing',           icon: Users },
  { label: '> DATE NIGHT',   value: 'date night',              icon: Moon },
  { label: '> QUICK BITE',   value: 'quick bite',              icon: Zap },
];

function GlitchIn({ children, delay = 0, style }: any) {
  const o = useRef(new Animated.Value(0)).current;
  const x = useRef(new Animated.Value(-10)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(o, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(x, { toValue: 5, duration: 50, useNativeDriver: true }),
          Animated.timing(x, { toValue: -3, duration: 50, useNativeDriver: true }),
          Animated.timing(x, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]),
      ]),
    ]).start();
  }, []);
  return <Animated.View style={[style, { opacity: o, transform: [{ translateX: x }] }]}>{children}</Animated.View>;
}

function PixelBorder({ children, color = C.neonGreen, style }: any) {
  return (
    <View style={[{
      borderWidth: 2, borderColor: color,
      shadowColor: color, shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5, shadowRadius: 8, elevation: 6,
    }, style]}>
      {children}
    </View>
  );
}

export default function RetroArcade() {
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
        <ActivityIndicator size="large" color={C.neonGreen} />
        <Text style={{ color: C.neonGreen, fontSize: 12, marginTop: 12, fontFamily: 'monospace', letterSpacing: 4 }}>LOADING...</Text>
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header — arcade title screen */}
      <GlitchIn>
        <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, alignItems: 'center' }}>
          <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace', letterSpacing: 6 }}>
            ▸ INSERT COIN ◂
          </Text>
          <Text style={{ fontSize: 38, fontWeight: '900', color: C.neonGreen, letterSpacing: 4, textTransform: 'uppercase', marginTop: 8, textShadowColor: C.neonGreen, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 }}>
            HARARE
          </Text>
          <Text style={{ fontSize: 22, fontWeight: '900', color: C.magenta, letterSpacing: 6, textShadowColor: C.magenta, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 }}>
            VIBE QUEST
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Text style={{ fontSize: 10, color: C.yellow, fontFamily: 'monospace' }}>★★★</Text>
            <Text style={{ fontSize: 10, color: C.blue, fontFamily: 'monospace', letterSpacing: 2 }}>PLAYER 1 READY</Text>
            <Text style={{ fontSize: 10, color: C.yellow, fontFamily: 'monospace' }}>★★★</Text>
          </View>
        </View>
      </GlitchIn>

      {/* Search — terminal input */}
      <GlitchIn delay={80}>
        <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
          <PixelBorder color={C.blue}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, paddingHorizontal: 14, paddingVertical: 10 }}>
              <Text style={{ color: C.blue, fontSize: 14, fontFamily: 'monospace', marginRight: 8 }}>{'>'}</Text>
              <TextInput
                style={{ flex: 1, fontSize: 14, color: C.neonGreen, fontFamily: 'monospace' }}
                placeholder="SEARCH_SPOT..."
                placeholderTextColor={C.muted}
                value={search}
                onChangeText={setSearch}
              />
              <Search size={16} color={C.blue} />
            </View>
          </PixelBorder>
        </View>
      </GlitchIn>

      {/* Budget — score-style display */}
      <GlitchIn delay={120}>
        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
          <PixelBorder color={C.magenta}>
            <View style={{ backgroundColor: C.surface, padding: 16 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Zap size={14} color={C.yellow} />
                  <Text style={{ fontSize: 11, color: C.yellow, fontFamily: 'monospace', letterSpacing: 2 }}>BUDGET_LVL</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                  <Text style={{ fontSize: 32, fontWeight: '900', color: C.neonGreen, fontFamily: 'monospace', textShadowColor: C.neonGreen, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 }}>${budget}</Text>
                </View>
              </View>
              <Slider
                minimumValue={5} maximumValue={50} step={1} value={budget}
                onValueChange={setBudget}
                minimumTrackTintColor={C.neonGreen}
                maximumTrackTintColor={C.border}
                thumbTintColor={C.neonGreen}
                style={{ width: '100%', height: 30 }}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace' }}>MIN:$5</Text>
                <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace' }}>MAX:$50</Text>
              </View>
            </View>
          </PixelBorder>
        </View>
      </GlitchIn>

      {/* Vibe Filters — arcade menu selectors */}
      <GlitchIn delay={160}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 6, marginBottom: 24 }}>
          {VIBE_FILTERS.map((vibe, i) => {
            const active = selectedVibe === vibe.value;
            const colors = [C.neonGreen, C.magenta, C.blue, C.yellow, C.neonGreen, C.magenta, C.blue, C.yellow];
            const ac = colors[i % colors.length];
            return (
              <Pressable
                key={vibe.value}
                onPress={() => setSelectedVibe(vibe.value)}
                style={{
                  paddingHorizontal: 14, paddingVertical: 8,
                  borderWidth: 2, borderColor: active ? ac : C.border,
                  backgroundColor: active ? ac + '20' : C.surface,
                }}
              >
                <Text style={{
                  fontSize: 10, fontWeight: '800', fontFamily: 'monospace',
                  color: active ? ac : C.muted, letterSpacing: 1,
                }}>{vibe.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </GlitchIn>

      {/* Trending — "HIGH SCORES" */}
      {trending.length > 0 && (
        <GlitchIn delay={200}>
          <View style={{ marginBottom: 24 }}>
            <View style={{ paddingHorizontal: 20, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Trophy size={16} color={C.yellow} />
              <Text style={{ fontSize: 12, fontWeight: '900', color: C.yellow, fontFamily: 'monospace', letterSpacing: 3 }}>HIGH_SCORES</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>
              {trending.map((r, i) => {
                const colors = [C.neonGreen, C.magenta, C.blue, C.yellow, C.neonGreen];
                const c = colors[i % colors.length];
                return (
                  <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)} style={{ width: 190 }}>
                    <PixelBorder color={c}>
                      <Image source={{ uri: r.image }} style={{ width: '100%', height: 120 }} contentFit="cover" />
                      <View style={{ padding: 10, backgroundColor: C.surface }}>
                        <Text style={{ fontSize: 12, fontWeight: '900', color: C.text, fontFamily: 'monospace' }} numberOfLines={1}>{r.name}</Text>
                        <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace', marginTop: 3 }} numberOfLines={1}>{r.location}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                          <Text style={{ fontSize: 18, fontWeight: '900', color: c, fontFamily: 'monospace' }}>{r.rating.toFixed(1)}</Text>
                          <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace' }}>{r.priceLevel}</Text>
                        </View>
                      </View>
                    </PixelBorder>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </GlitchIn>
      )}

      {/* Scan CTA — arcade button */}
      <GlitchIn delay={250}>
        <Pressable onPress={() => router.push('/scan/capture')} style={{
          marginHorizontal: 20, marginBottom: 24,
        }}>
          <PixelBorder color={C.neonGreen}>
            <View style={{
              backgroundColor: C.neonGreen + '15', padding: 16,
              flexDirection: 'row', alignItems: 'center',
            }}>
              <View style={{ backgroundColor: C.neonGreen, padding: 10, marginRight: 14 }}>
                <ScanLine size={22} color={C.bg} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '900', color: C.neonGreen, fontFamily: 'monospace', letterSpacing: 1 }}>▸ SCAN_MENU</Text>
                <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace', marginTop: 2 }}>ACTIVATE SCANNER MODULE</Text>
              </View>
              <ArrowRight size={20} color={C.neonGreen} />
            </View>
          </PixelBorder>
        </Pressable>
      </GlitchIn>

      {/* Restaurant listings — arcade cards */}
      <View style={{ paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: C.border }}>
          <Target size={14} color={C.blue} />
          <Text style={{ fontSize: 11, fontWeight: '900', color: C.blue, fontFamily: 'monospace', letterSpacing: 3 }}>
            TARGETS_FOUND: {filtered.length}
          </Text>
        </View>

        {filtered.map((r, i) => {
          const cardColors = [C.neonGreen, C.magenta, C.blue, C.yellow];
          const cc = cardColors[i % cardColors.length];
          return (
            <GlitchIn key={r.id} delay={300 + i * 50}>
              <Pressable
                onPress={() => router.push(`/restaurant/${r.slug}`)}
                style={{ marginBottom: 16 }}
              >
                <PixelBorder color={cc}>
                  <Image source={{ uri: r.image }} style={{ width: '100%', height: 170 }} contentFit="cover" />
                  <View style={{ padding: 16, backgroundColor: C.surface }}>
                    {/* Name & Price */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: C.text, fontFamily: 'monospace', flex: 1 }} numberOfLines={1}>{r.name}</Text>
                      <View style={{ backgroundColor: cc, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={{ fontSize: 11, fontWeight: '900', color: C.bg, fontFamily: 'monospace' }}>{r.priceLevel}</Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace', marginTop: 4 }}>{r.location}</Text>

                    {/* Stats row — score display */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border }}>
                      <View style={{ alignItems: 'center' }}>
                        <Text style={{ fontSize: 22, fontWeight: '900', color: cc, fontFamily: 'monospace' }}>{r.rating.toFixed(1)}</Text>
                        <Text style={{ fontSize: 8, color: C.muted, fontFamily: 'monospace', letterSpacing: 2 }}>SCORE</Text>
                      </View>
                      <View style={{ width: 1, height: 28, backgroundColor: C.border }} />
                      <View style={{ alignItems: 'center' }}>
                        <Text style={{ fontSize: 14, fontWeight: '900', color: C.neonGreen, fontFamily: 'monospace' }}>${r.costPerPerson}</Text>
                        <Text style={{ fontSize: 8, color: C.muted, fontFamily: 'monospace', letterSpacing: 2 }}>COST</Text>
                      </View>
                      <View style={{ width: 1, height: 28, backgroundColor: C.border }} />
                      <View style={{ alignItems: 'center' }}>
                        <Text style={{ fontSize: 14, fontWeight: '900', color: C.yellow, fontFamily: 'monospace' }}>${r.estimatedTaxi}</Text>
                        <Text style={{ fontSize: 8, color: C.muted, fontFamily: 'monospace', letterSpacing: 2 }}>TAXI</Text>
                      </View>
                    </View>

                    {/* Vibe tags — pixel chips */}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
                      {r.vibes.map((v, vi) => {
                        const tc = cardColors[vi % cardColors.length];
                        return (
                          <View key={`${r.id}-${v}-${vi}`} style={{
                            borderWidth: 1, borderColor: tc, paddingHorizontal: 8, paddingVertical: 3,
                            backgroundColor: tc + '10',
                          }}>
                            <Text style={{ fontSize: 8, fontWeight: '900', color: tc, fontFamily: 'monospace', letterSpacing: 2, textTransform: 'uppercase' }}>{v}</Text>
                          </View>
                        );
                      })}
                    </ScrollView>
                  </View>
                </PixelBorder>
              </Pressable>
            </GlitchIn>
          );
        })}
      </View>

      {/* Footer */}
      <View style={{ alignItems: 'center', paddingVertical: 24 }}>
        <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace', letterSpacing: 4 }}>
          — GAME OVER —
        </Text>
      </View>
    </ScrollView>
  );
}

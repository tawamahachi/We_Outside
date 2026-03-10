import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search, Activity, Cpu, Terminal, Database, ShieldAlert, AlignLeft } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 10: CYBER-DASHBOARD
 * High-tech, utilitarian HUD, data-heavy
 * Deep slate bg, cyan & amber accents, monospace data points, grid structures
 */

const C = {
  bg: '#070A0F',
  surface: '#0B1015',
  card: '#121922',
  text: '#E2E8F0',
  muted: '#64748B',
  cyan: '#00F0FF',
  amber: '#FFB000',
  red: '#FF3366',
  border: '#1E293B',
  borderGlow: 'rgba(0, 240, 255, 0.3)',
};

const VIBE_FILTERS = [
  { label: 'SYS_ALL', value: '', icon: Database },
  { label: 'PARAM_COZY', value: 'cozy', icon: Coffee },
  { label: 'PARAM_LIVE', value: 'lively', icon: Activity },
  { label: 'PARAM_RMTC', value: 'romantic', icon: Heart },
  { label: 'PARAM_OUT', value: 'outdoor', icon: Tent },
  { label: 'PARAM_FAM', value: 'family', icon: Users },
  { label: 'PARAM_CSL', value: 'casual', icon: Utensils },
  { label: 'PARAM_UPS', value: 'upscale', icon: Wine },
];

function DataLine({ label, value, color = C.cyan }: any) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: C.border }}>
      <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace' }}>{label}</Text>
      <Text style={{ fontSize: 10, color: color, fontFamily: 'monospace', fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

function HudFrame({ children, title, amber = false }: any) {
  const accent = amber ? C.amber : C.cyan;
  return (
    <View style={{ 
      borderWidth: 1, borderColor: C.border, backgroundColor: C.surface,
      marginBottom: 16, borderLeftWidth: 3, borderLeftColor: accent
    }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 8, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border }}>
        <Terminal size={12} color={accent} style={{ marginRight: 8 }} />
        <Text style={{ fontSize: 10, color: accent, fontFamily: 'monospace', fontWeight: '700', letterSpacing: 2 }}>{title}</Text>
      </View>
      <View style={{ padding: 12 }}>
        {children}
      </View>
    </View>
  );
}

export default function CyberDashboard() {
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
        <ActivityIndicator size="large" color={C.cyan} />
        <Text style={{ color: C.cyan, fontSize: 10, fontFamily: 'monospace', marginTop: 12 }}>INITIALIZING_SECURE_CONNECTION...</Text>
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header — System Status */}
      <View style={{ paddingHorizontal: 16, paddingTop: 48, paddingBottom: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.border, paddingBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Cpu size={18} color={C.cyan} />
            <Text style={{ fontSize: 16, fontWeight: '900', color: C.text, fontFamily: 'monospace', letterSpacing: 2 }}>ORACLE_SYS</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.cyan, shadowColor: C.cyan, shadowRadius: 4, shadowOpacity: 1, elevation: 4 }} />
            <Text style={{ fontSize: 10, color: C.cyan, fontFamily: 'monospace' }}>ONLINE</Text>
          </View>
        </View>
        <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace', marginTop: 8 }}>LOCATION_MODULE: HARARE, ZW</Text>
        <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace', marginTop: 2 }}>SECTOR_SCAN: ACTIVE</Text>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        {/* Search Parameter */}
        <HudFrame title="QUERY_INPUT">
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: C.cyan, fontSize: 14, fontFamily: 'monospace', marginRight: 8 }}>&gt;</Text>
            <TextInput
              style={{ flex: 1, fontSize: 14, color: C.text, fontFamily: 'monospace' }}
              placeholder="ENTER_SEARCH_STRING_"
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </HudFrame>

        {/* Budget Allocation */}
        <HudFrame title="BUDGET_ALLOCATION">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 10, color: C.muted, fontFamily: 'monospace' }}>MAX_USD_PP</Text>
            <View style={{ backgroundColor: C.cyan + '20', borderWidth: 1, borderColor: C.cyan, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: C.cyan, fontFamily: 'monospace' }}>[{budget}.00]</Text>
            </View>
          </View>
          <Slider
            minimumValue={5} maximumValue={50} step={1} value={budget}
            onValueChange={setBudget}
            minimumTrackTintColor={C.cyan}
            maximumTrackTintColor={C.border}
            thumbTintColor={C.cyan}
            style={{ width: '100%', height: 20 }}
          />
        </HudFrame>

        {/* Vibe Selection */}
        <HudFrame title="ENVIRONMENT_FILTERS">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {VIBE_FILTERS.map(vibe => {
              const active = selectedVibe === vibe.value;
              return (
                <Pressable
                  key={vibe.value}
                  onPress={() => setSelectedVibe(vibe.value)}
                  style={{
                    paddingHorizontal: 8, paddingVertical: 6,
                    borderWidth: 1, borderColor: active ? C.amber : C.border,
                    backgroundColor: active ? C.amber + '15' : 'transparent',
                    flexDirection: 'row', alignItems: 'center', gap: 6,
                  }}
                >
                  <Text style={{ fontSize: 9, fontWeight: active ? '700' : '400', color: active ? C.amber : C.muted, fontFamily: 'monospace' }}>
                    {active ? '■' : '□'} {vibe.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </HudFrame>

        {/* Scanner CTA */}
        <Pressable onPress={() => router.push('/scan/capture')}>
          <HudFrame title="OPTICAL_SCANNER" amber>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ borderWidth: 1, borderColor: C.amber, padding: 10, marginRight: 16 }}>
                <ScanLine size={18} color={C.amber} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: C.amber, fontFamily: 'monospace' }}>INITIATE_MENU_SCAN</Text>
                <Text style={{ fontSize: 9, color: C.muted, fontFamily: 'monospace', marginTop: 4 }}>AWAITING_IMAGE_INPUT...</Text>
              </View>
              <Text style={{ fontSize: 12, color: C.amber, fontFamily: 'monospace' }}>[EXECUTE]</Text>
            </View>
          </HudFrame>
        </Pressable>

        {/* High Priority Alerts (Trending) */}
        {trending.length > 0 && (
          <HudFrame title="HIGH_TRAFFIC_NODES" amber>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {trending.map((r) => (
                <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)} style={{ width: 140 }}>
                  <View style={{ borderWidth: 1, borderColor: C.border, backgroundColor: C.card }}>
                    <Image source={{ uri: r.image }} style={{ width: '100%', height: 80, opacity: 0.8 }} contentFit="cover" />
                    <View style={{ padding: 8 }}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: C.text, fontFamily: 'monospace' }} numberOfLines={1}>{r.name}</Text>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                        <Text style={{ fontSize: 9, color: C.amber, fontFamily: 'monospace' }}>R:{r.rating.toFixed(1)}</Text>
                        <Text style={{ fontSize: 9, color: C.muted, fontFamily: 'monospace' }}>{r.priceLevel}</Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </HudFrame>
        )}

        {/* Data Table (Listings) */}
        <HudFrame title={`DATA_NODES_FOUND:[${filtered.length}]`}>
          {filtered.map((r, i) => (
            <Pressable
              key={r.id}
              onPress={() => router.push(`/restaurant/${r.slug}`)}
              style={{
                marginBottom: 12, paddingBottom: 12,
                borderBottomWidth: i === filtered.length - 1 ? 0 : 1,
                borderBottomColor: C.border,
                borderStyle: 'dashed',
              }}
            >
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {/* Data Block Left */}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: C.cyan, fontFamily: 'monospace' }} numberOfLines={1}>{r.name}</Text>
                    {r.trending && (
                      <View style={{ backgroundColor: C.red + '20', borderWidth: 1, borderColor: C.red, paddingHorizontal: 4 }}>
                        <Text style={{ fontSize: 8, color: C.red, fontFamily: 'monospace' }}>HOT</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 9, color: C.muted, fontFamily: 'monospace', marginBottom: 8 }}>LOC:{r.location}</Text>
                  
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                    {r.vibes.map((v, vi) => (
                      <Text key={`${r.id}-${v}-${vi}`} style={{ fontSize: 8, color: C.muted, fontFamily: 'monospace' }}>
                        [{v}]
                      </Text>
                    ))}
                  </View>
                </View>

                {/* Data Block Right (Stats) */}
                <View style={{ width: 110, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: C.border }}>
                  <DataLine label="RATING" value={r.rating.toFixed(1)} />
                  <DataLine label="COST_PP" value={`$${r.costPerPerson}`} />
                  <DataLine label="TAXI_EST" value={`$${r.estimatedTaxi}`} color={C.amber} />
                  <DataLine label="CLASS" value={r.priceLevel} color={C.text} />
                </View>
              </View>
            </Pressable>
          ))}
        </HudFrame>

        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
          <Text style={{ fontSize: 9, color: C.muted, fontFamily: 'monospace' }}>END_OF_TRANSMISSION</Text>
        </View>
      </View>
    </ScrollView>
  );
}

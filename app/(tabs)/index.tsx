import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Platform } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Flame, Star, Heart, Tent, Wine, Coffee, Music, Utensils, Users, MapPin, User } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const VIBE_CHIPS = ['COZY', 'LIVELY', 'ROMANTIC', 'CHAOTIC', 'OUTDOOR', 'FAMILY', 'UPSCALE'];

const STYLE_OPTIONS = [
  { label: 'QUICK GRAB', sub: 'Immediate / Low Latency' },
  { label: 'FINE DINING', sub: 'Extended / High Fidelity' },
  { label: 'HIDDEN GEM', sub: 'Encrypted / Local Only' },
];

const BUDGET_LABELS: Record<number, string> = {
  1: '$20',
  2: '$50',
  3: '$100',
  4: '$200',
};

export default function HomeScreen() {
  const router = useRouter();
  const [budgetLevel, setBudgetLevel] = useState(2);
  const [selectedVibe, setSelectedVibe] = useState('COZY');
  const [peopleCount, setPeopleCount] = useState(2);
  const [selectedStyle, setSelectedStyle] = useState('QUICK GRAB');

  const [trending, setTrending] = useState<RestaurantListItem[]>([]);

  useEffect(() => {
    getAllRestaurants().then((data) => {
      setTrending(data.filter(r => r.trending).slice(0, 5));
    });
  }, []);

  const budgetValue = { 1: 20, 2: 50, 3: 100, 4: 200 }[budgetLevel] ?? 50;
  const vibeParam = selectedVibe.toLowerCase();
  const planUrl = `/plan?budget=${budgetValue}&vibe=${vibeParam}&people=${peopleCount}&stops=3`;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#000000' }}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* ── Header ── */}
      <View style={{ paddingTop: 60, paddingBottom: 8, alignItems: 'center' }}>
        <Text style={{ fontFamily: mono, fontSize: 42, fontWeight: '900', color: '#FFFFFF', letterSpacing: -2, textTransform: 'uppercase' }}>
          WE OUTSIDE
        </Text>
        <Text style={{ fontFamily: mono, fontSize: 10, color: '#555', letterSpacing: 4, marginTop: 4 }}>
          DISCOVERY ENGINE // VER 1.0.42
        </Text>
      </View>

      {/* ── [01] Budget ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#FFFFFF', textTransform: 'uppercase', marginBottom: 12 }}>
          [01] Set the Budget
        </Text>
        <View style={{ borderWidth: 1, borderColor: '#FFFFFF', padding: 20, backgroundColor: '#000' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontFamily: mono, fontSize: 28, fontWeight: '900', color: '#FFFFFF' }}>
              {BUDGET_LABELS[budgetLevel]}
            </Text>
          </View>
          <Slider
            minimumValue={1}
            maximumValue={4}
            step={1}
            value={budgetLevel}
            onValueChange={setBudgetLevel}
            minimumTrackTintColor="#666"
            maximumTrackTintColor="#333"
            thumbTintColor="#FFFFFF"
            style={{ width: '100%', height: 30 }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#666' }}>$ (BROKE)</Text>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#666' }}>$$$ (BALLIN')</Text>
          </View>
        </View>
      </View>

      {/* ── [02] Party Size ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#FFFFFF', textTransform: 'uppercase', marginBottom: 12 }}>
          [02] Party Size
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[1, 2, 3, 4, 5].map(n => {
            const active = peopleCount === n;
            return (
              <Pressable
                key={n}
                onPress={() => setPeopleCount(n)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderWidth: 1,
                  borderColor: '#FFFFFF',
                  backgroundColor: active ? '#FFFFFF' : '#000000',
                  alignItems: 'center',
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 18,
                  fontWeight: '700',
                  color: active ? '#000000' : '#FFFFFF',
                }}>
                  {n === 5 ? '5+' : String(n)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ── [03] Choose the Vibe ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#FFFFFF', textTransform: 'uppercase', marginBottom: 12 }}>
          [03] Choose the Vibe
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {VIBE_CHIPS.map(vibe => {
            const active = selectedVibe === vibe;
            return (
              <Pressable
                key={vibe}
                onPress={() => setSelectedVibe(vibe)}
                style={{
                  borderWidth: 1,
                  borderColor: '#FFFFFF',
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  backgroundColor: active ? '#FFFFFF' : '#000000',
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: '700',
                  color: active ? '#000000' : '#FFFFFF',
                }}>
                  {vibe}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ── [04] Select Style ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#FFFFFF', textTransform: 'uppercase', marginBottom: 12 }}>
          [04] Select Style
        </Text>
        <View style={{ gap: 12 }}>
          {STYLE_OPTIONS.map(opt => {
            const active = selectedStyle === opt.label;
            return (
              <Pressable
                key={opt.label}
                onPress={() => setSelectedStyle(opt.label)}
                style={{
                  borderWidth: 1,
                  borderColor: '#FFFFFF',
                  padding: 16,
                  backgroundColor: active ? '#FFFFFF' : '#000000',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View>
                  <Text style={{
                    fontFamily: mono,
                    fontSize: 16,
                    fontWeight: '700',
                    color: active ? '#000000' : '#FFFFFF',
                    textTransform: 'uppercase',
                  }}>
                    {opt.label}
                  </Text>
                  <Text style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: active ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.4)',
                    textTransform: 'uppercase',
                    marginTop: 2,
                  }}>
                    {opt.sub}
                  </Text>
                </View>
                <Text style={{
                  fontSize: 18,
                  color: active ? '#000000' : '#FFFFFF',
                }}>
                  {active ? '■' : '□'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ── Trending (retro cards) ── */}
      {trending.length > 0 && (
        <View style={{ marginTop: 40, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: mono, fontSize: 24, color: '#FFFFFF', textTransform: 'uppercase', marginBottom: 12 }}>
            [05] Trending Now
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {trending.map((r) => (
              <Pressable key={r.id} onPress={() => router.push(`/restaurant/${r.slug}`)}>
                <View style={{ width: 180, borderWidth: 1, borderColor: '#FFFFFF', backgroundColor: '#000' }}>
                  <Image source={{ uri: r.image }} style={{ width: '100%', height: 110 }} contentFit="cover" />
                  <View style={{ padding: 10, borderTopWidth: 1, borderTopColor: '#FFFFFF' }}>
                    <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#FFFFFF', textTransform: 'uppercase' }} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: '#666', marginTop: 2 }} numberOfLines={1}>
                      {r.location}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: '#FFFFFF' }}>{r.rating.toFixed(1)}</Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: '#666' }}>{r.priceLevel}</Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ── Generate Master Plan ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 40 }}>
        <Pressable
          onPress={() => router.push(planUrl as any)}
          style={{
            borderWidth: 2,
            borderColor: '#FFFFFF',
            paddingVertical: 18,
            backgroundColor: '#FFFFFF',
            alignItems: 'center',
          }}
        >
          <Text style={{
            fontFamily: mono,
            fontSize: 22,
            fontWeight: '900',
            color: '#000000',
            textTransform: 'uppercase',
            letterSpacing: 4,
          }}>
            GENERATE MASTER PLAN _
          </Text>
        </Pressable>
      </View>

      {/* ── Footer ── */}
      <View style={{ alignItems: 'center', marginTop: 48, paddingHorizontal: 16 }}>
        <View style={{ borderWidth: 1, borderColor: '#333', paddingHorizontal: 12, paddingVertical: 4, marginBottom: 8 }}>
          <Text style={{ fontFamily: mono, fontSize: 9, color: '#555' }}>ID: 0x4F2A // STATUS: STANDBY</Text>
        </View>
        <Text style={{ fontFamily: mono, fontSize: 8, color: '#333', letterSpacing: 2, textTransform: 'uppercase' }}>
          Proprietary Interface // (C) 2026 WE OUTSIDE INC.
        </Text>
      </View>
    </ScrollView>
  );
}

import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, ActivityIndicator, Animated } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScanLine, Flame, Star, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users, Search } from 'lucide-react-native';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import Slider from '@react-native-community/slider';

/*
 * UI 7: BAUHAUS GRID
 * Modernist, structural, utilitarian
 * Stark white background, pure primary colors (red/blue/yellow), thick black lines
 */

const C = {
  bg: '#F5F5F0',
  text: '#111111',
  muted: '#555555',
  border: '#111111',
  red: '#E53935',
  blue: '#1E88E5',
  yellow: '#FDD835',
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

function Divider() {
  return <View style={{ height: 3, backgroundColor: C.border }} />;
}

export default function BauhausGrid() {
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
        <ActivityIndicator size="large" color={C.blue} />
      </View>
    );
  }

  const trending = restaurants.filter(r => r.trending).slice(0, 5);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Top Banner */}
      <View style={{ height: 16, backgroundColor: C.red, width: '100%' }} />
      <View style={{ height: 3, backgroundColor: C.border, width: '100%' }} />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
        
        {/* Header */}
        <View style={{ padding: 24 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: C.text, letterSpacing: 4, textTransform: 'uppercase', marginBottom: 8 }}>
            HRE // 2026
          </Text>
          <Text style={{ fontSize: 48, fontWeight: '900', color: C.text, letterSpacing: -2, lineHeight: 48, textTransform: 'uppercase' }}>
            VIBE{'\n'}INDEX
          </Text>
        </View>

        <Divider />

        {/* Search */}
        <View style={{ padding: 24, backgroundColor: C.blue }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFF', textTransform: 'uppercase', marginBottom: 12, letterSpacing: 1 }}>Locate</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', paddingHorizontal: 16, paddingVertical: 14, borderWidth: 3, borderColor: C.border }}>
            <Search size={20} color={C.text} />
            <TextInput
              style={{ flex: 1, marginLeft: 12, fontSize: 16, color: C.text, fontWeight: '700', textTransform: 'uppercase' }}
              placeholder="QUERY..."
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>

        <Divider />

        {/* Budget Slider */}
        <View style={{ padding: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: C.text, textTransform: 'uppercase', letterSpacing: 1 }}>Max Value</Text>
            <View style={{ backgroundColor: C.yellow, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 3, borderColor: C.border }}>
              <Text style={{ fontSize: 24, fontWeight: '900', color: C.text }}>${budget}</Text>
            </View>
          </View>
          <Slider
            minimumValue={5} maximumValue={50} step={1} value={budget}
            onValueChange={setBudget}
            minimumTrackTintColor={C.text}
            maximumTrackTintColor="#DDDDDD"
            thumbTintColor={C.red}
            style={{ width: '100%', height: 30 }}
          />
        </View>

        <Divider />

        {/* Vibe Filters */}
        <View style={{ paddingVertical: 24 }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: C.text, textTransform: 'uppercase', letterSpacing: 1, paddingHorizontal: 24, marginBottom: 16 }}>Parameters</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
            {VIBE_FILTERS.map(vibe => {
              const active = selectedVibe === vibe.value;
              return (
                <Pressable
                  key={vibe.value}
                  onPress={() => setSelectedVibe(vibe.value)}
                  style={{
                    paddingHorizontal: 16, paddingVertical: 12,
                    borderWidth: 3, borderColor: C.border,
                    backgroundColor: active ? C.text : '#FFF',
                    shadowColor: C.border, shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : C.text, letterSpacing: 1 }}>{vibe.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <Divider />

        {/* Scan CTA */}
        <Pressable onPress={() => router.push('/scan/capture')}>
          <View style={{ padding: 24, backgroundColor: C.yellow, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ borderWidth: 3, borderColor: C.border, padding: 12, backgroundColor: '#FFF', marginRight: 16 }}>
              <ScanLine size={32} color={C.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 24, fontWeight: '900', color: C.text, textTransform: 'uppercase', letterSpacing: -0.5 }}>Scan Menu</Text>
              <Text style={{ fontSize: 13, fontWeight: '800', color: C.text, marginTop: 4 }}>DATA EXTRACTION MODULE</Text>
            </View>
            <ArrowRight size={32} color={C.text} />
          </View>
        </Pressable>

        <Divider />

        {/* Results */}
        <View style={{ padding: 24 }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: C.text, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 20 }}>
            Output: {filtered.length} Items
          </Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {filtered.map((r, i) => {
              // Alternate accent colors for cards
              const accents = [C.red, C.blue, C.yellow];
              const accent = accents[i % accents.length];
              
              return (
                <Pressable
                  key={r.id}
                  onPress={() => router.push(`/restaurant/${r.slug}`)}
                  style={{
                    width: '100%', marginBottom: 24,
                    borderWidth: 3, borderColor: C.border, backgroundColor: '#FFF',
                    shadowColor: C.border, shadowOffset: { width: 6, height: 6 }, shadowOpacity: 1, shadowRadius: 0,
                  }}
                >
                  <Image source={{ uri: r.image }} style={{ width: '100%', height: 200, borderBottomWidth: 3, borderBottomColor: C.border }} contentFit="cover" />
                  
                  <View style={{ flexDirection: 'row' }}>
                    {/* Left/Main Content */}
                    <View style={{ flex: 1, padding: 16, borderRightWidth: 3, borderRightColor: C.border }}>
                      <Text style={{ fontSize: 20, fontWeight: '900', color: C.text, textTransform: 'uppercase' }} numberOfLines={1}>{r.name}</Text>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: C.muted, textTransform: 'uppercase', marginTop: 4 }}>{r.location}</Text>
                      
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                        {r.vibes.map((v, vi) => (
                          <View key={`${r.id}-${v}-${vi}`} style={{ backgroundColor: '#EEE', paddingHorizontal: 8, paddingVertical: 4 }}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: C.text, textTransform: 'uppercase' }}>{v}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                    
                    {/* Right/Stats Content */}
                    <View style={{ width: 100, backgroundColor: accent, padding: 16, justifyContent: 'center', alignItems: 'center' }}>
                      <Text style={{ fontSize: 24, fontWeight: '900', color: accent === C.blue ? '#FFF' : C.text }}>{r.rating.toFixed(1)}</Text>
                      <Star size={16} fill={accent === C.blue ? '#FFF' : C.text} color={accent === C.blue ? '#FFF' : C.text} style={{ marginVertical: 4 }} />
                      <Text style={{ fontSize: 16, fontWeight: '900', color: accent === C.blue ? '#FFF' : C.text, marginTop: 12 }}>{r.priceLevel}</Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

      </ScrollView>
    </View>
  );
}

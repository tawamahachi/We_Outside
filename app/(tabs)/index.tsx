import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Platform, Modal, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Flame, Star, Heart, Tent, Wine, Coffee, Music, Utensils, Users, MapPin, User, X } from 'lucide-react-native';
import Animated, { 
  useSharedValue, 
  useAnimatedStyle, 
  withSpring, 
  withRepeat, 
  withTiming, 
  withSequence,
  FadeInDown
} from 'react-native-reanimated';
import { getAllRestaurants, type RestaurantListItem } from '@/lib/restaurants';
import { generateRestaurantCombos, type MealOption } from '@/lib/ai-planner';
import Slider from '@react-native-community/slider';
import { getWeeklySeed, seededRandom } from '@/lib/utils';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const VIBE_CHIPS = [
  'COZY', 'LIVELY', 'ROMANTIC', 'CHAOTIC', 'OUTDOOR', 'FAMILY', 'UPSCALE',
  'QUICK GRAB', 'FINE DINING', 'HIDDEN GEM'
];

const CUISINE_CHIPS = [
  'CHINESE', 'THAI', 'INDIAN', 'MEXICAN', 
  'PORTUGUESE', 'JAPANESE', 'GREEK', 'TURKISH'
];


const AnimatedPressableBase = Animated.createAnimatedComponent(Pressable);

function AnimatedPressable(props: any) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }));

  return (
    <AnimatedPressableBase
      {...props}
      onPressIn={() => { scale.value = withSpring(0.98); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      style={[props.style, animatedStyle]}
    >
      {props.children}
    </AnimatedPressableBase>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const [budgetAmount, setBudgetAmount] = useState(50);
  const [selectedVibes, setSelectedVibes] = useState<string[]>(['COZY']);
  const [peopleCount, setPeopleCount] = useState(2);
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);

  const [suggestions, setSuggestions] = useState<RestaurantListItem[]>([]);
  const [pregeneratedCombos, setPregeneratedCombos] = useState<Record<string, MealOption[]>>({});
  
  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantListItem | null>(null);
  const [loadingCombos, setLoadingCombos] = useState(false);
  const [combos, setCombos] = useState<MealOption[]>([]);

  // Animations
  const headerOpacity = useSharedValue(0);
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    // Header fade in on mount
    headerOpacity.value = withTiming(1, { duration: 1000 });
    
    // Master Plan button continuous pulse
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.02, { duration: 1000 }),
        withTiming(1, { duration: 1000 })
      ),
      -1,
      true
    );

    getAllRestaurants().then((data) => {
      // Get 5 restaurants rotating weekly
      const seed = getWeeklySeed();
      const rand = seededRandom(seed);
      const shuffled = [...data].sort(() => 0.5 - rand());
      setSuggestions(shuffled.slice(0, 5));
    });
  }, []);

  useEffect(() => {
    if (suggestions.length === 0) return;
    
    let isActive = true;
    const fetchCombos = async () => {
      for (const r of suggestions) {
        if (!isActive) break;
        // Skip if already generated for this exact state (would need compound key or just rely on clearing state if needed, but simple is fine for now)
        try {
          const generated = await generateRestaurantCombos(r.name, budgetAmount, peopleCount);
          if (isActive) {
            setPregeneratedCombos(prev => ({ ...prev, [r.id]: generated }));
          }
        } catch (error) {
          console.error(`Failed to pregenerate combos for ${r.name}:`, error);
        }
      }
    };

    // Reset combos when parameters change
    setPregeneratedCombos({});
    fetchCombos();

    return () => { isActive = false; };
  }, [suggestions, budgetAmount, peopleCount]);

  const handleRestaurantPress = async (restaurant: RestaurantListItem) => {
    setSelectedRestaurant(restaurant);
    setModalVisible(true);
    
    if (pregeneratedCombos[restaurant.id]) {
      setCombos(pregeneratedCombos[restaurant.id]);
      setLoadingCombos(false);
      return;
    }

    setLoadingCombos(true);
    setCombos([]);

    try {
      const generatedCombos = await generateRestaurantCombos(
        restaurant.name,
        budgetAmount,
        peopleCount
      );
      setCombos(generatedCombos);
      setPregeneratedCombos(prev => ({ ...prev, [restaurant.id]: generatedCombos }));
    } catch (error) {
      console.error('Failed to generate combos:', error);
    } finally {
      setLoadingCombos(false);
    }
  };

  const vibeParam = selectedVibes.join(',').toLowerCase();
  const cuisineParam = selectedCuisines.join(',').toLowerCase();
  const planUrl = `/plan?budget=${budgetAmount}&vibe=${vibeParam}&people=${peopleCount}&stops=3&cuisine=${cuisineParam}`;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#F4F1EA' }}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* ── Header ── */}
      <Animated.View style={[{ paddingTop: 60, paddingBottom: 8, alignItems: 'center' }, { opacity: headerOpacity }]}>
        <Text style={{ fontFamily: mono, fontSize: 42, fontWeight: '900', color: '#3D3830', letterSpacing: -2, textTransform: 'uppercase' }}>
          WE OUTSIDE
        </Text>
        <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', letterSpacing: 4, marginTop: 4 }}>
          DISCOVERY ENGINE // VER 2.0.0
        </Text>
      </Animated.View>

      {/* ── [01] Budget ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#3D3830', textTransform: 'uppercase', marginBottom: 12 }}>
          [01] Set the Budget
        </Text>
        <View style={{ borderWidth: 1, borderColor: '#3D3830', padding: 20, backgroundColor: '#F4F1EA' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontFamily: mono, fontSize: 28, fontWeight: '900', color: '#3D3830' }}>
              ${budgetAmount}
            </Text>
          </View>
          <Slider
            minimumValue={10}
            maximumValue={300}
            step={5}
            value={budgetAmount}
            onValueChange={setBudgetAmount}
            minimumTrackTintColor="#7A756B"
            maximumTrackTintColor="#D2C9B3"
            thumbTintColor="#3D3830"
            style={{ width: '100%', height: 30 }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B' }}>$ (BROKE)</Text>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B' }}>$$$ (BALLIN')</Text>
          </View>
        </View>
      </View>

      {/* ── [02] Party Size ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#3D3830', textTransform: 'uppercase', marginBottom: 12 }}>
          [02] Party Size
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[1, 2, 3, 4, 5].map(n => {
            const active = peopleCount === n;
            return (
              <AnimatedPressable
                key={n}
                onPress={() => setPeopleCount(n)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderWidth: 1,
                  borderColor: '#3D3830',
                  backgroundColor: active ? '#8BA390' : '#F4F1EA',
                  alignItems: 'center',
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 18,
                  fontWeight: '700',
                  color: active ? '#F4F1EA' : '#3D3830',
                }}>
                  {n === 5 ? '5+' : String(n)}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      {/* ── [03] Choose the Vibe ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#3D3830', textTransform: 'uppercase', marginBottom: 12 }}>
          [03] Choose the Vibe
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {VIBE_CHIPS.map(vibe => {
            const active = selectedVibes.includes(vibe);
            return (
              <AnimatedPressable
                key={vibe}
                onPress={() => setSelectedVibes(prev => 
                  prev.includes(vibe) ? prev.filter(v => v !== vibe) : [...prev, vibe]
                )}
                style={{
                  borderWidth: 1,
                  borderColor: '#3D3830',
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  backgroundColor: active ? '#8BA390' : '#F4F1EA',
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: '700',
                  color: active ? '#F4F1EA' : '#3D3830',
                }}>
                  {vibe}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      {/* ── [04] Cuisines & Countries ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: '#3D3830', textTransform: 'uppercase', marginBottom: 12 }}>
          [04] Cuisines & Countries
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {CUISINE_CHIPS.map(cuisine => {
            const active = selectedCuisines.includes(cuisine);
            return (
              <AnimatedPressable
                key={cuisine}
                onPress={() => setSelectedCuisines(prev => 
                  prev.includes(cuisine) ? prev.filter(c => c !== cuisine) : [...prev, cuisine]
                )}
                style={{
                  borderWidth: 1,
                  borderColor: '#3D3830',
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  backgroundColor: active ? '#8BA390' : '#F4F1EA',
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: '700',
                  color: active ? '#F4F1EA' : '#3D3830',
                }}>
                  {cuisine}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      {/* ── Suggestions (randomized cards) ── */}
      {suggestions.length > 0 && (
        <View style={{ marginTop: 40, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: mono, fontSize: 24, color: '#3D3830', textTransform: 'uppercase', marginBottom: 12 }}>
            [05] Suggestions
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {suggestions.map((r, i) => (
              <AnimatedPressable 
                key={r.id} 
                entering={FadeInDown.delay(i * 100).springify()}
                onPress={() => handleRestaurantPress(r)}
              >
                <View style={{ width: 180, borderWidth: 1, borderColor: '#3D3830', backgroundColor: '#F4F1EA' }}>
                  <Image source={{ uri: r.image }} style={{ width: '100%', height: 110 }} contentFit="cover" />
                  <View style={{ padding: 10, borderTopWidth: 1, borderTopColor: '#3D3830' }}>
                    <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#3D3830', textTransform: 'uppercase' }} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', marginTop: 2 }} numberOfLines={1}>
                      {r.location}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: '#3D3830' }}>{r.rating.toFixed(1)}</Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B' }}>{r.priceLevel}</Text>
                    </View>
                  </View>
                </View>
              </AnimatedPressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ── Generate Master Plan ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 40 }}>
        <AnimatedPressable
          onPress={() => router.push(planUrl as any)}
          style={{
            borderWidth: 2,
            borderColor: '#3D3830',
            paddingVertical: 18,
            backgroundColor: '#3D3830',
            alignItems: 'center',
            transform: [{ scale: pulseScale }]
          }}
        >
          <Text style={{
            fontFamily: mono,
            fontSize: 22,
            fontWeight: '900',
            color: '#F4F1EA',
            textTransform: 'uppercase',
            letterSpacing: 4,
          }}>
            GENERATE MASTER PLAN _
          </Text>
        </AnimatedPressable>
      </View>

      {/* ── Footer ── */}
      <View style={{ alignItems: 'center', marginTop: 48, paddingHorizontal: 16 }}>
        <View style={{ borderWidth: 1, borderColor: '#D2C9B3', paddingHorizontal: 12, paddingVertical: 4, marginBottom: 8 }}>
          <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B' }}>ID: 0x4F2A // STATUS: STANDBY</Text>
        </View>
        <Text style={{ fontFamily: mono, fontSize: 8, color: '#D2C9B3', letterSpacing: 2, textTransform: 'uppercase' }}>
          Proprietary Interface // (C) 2026 WE OUTSIDE INC.
        </Text>
      </View>

      {/* ── Combo Popup Modal ── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(244, 241, 234, 0.95)', justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: '#F4F1EA',
            borderTopWidth: 2,
            borderLeftWidth: 2,
            borderRightWidth: 2,
            borderColor: '#3D3830',
            padding: 24,
            height: '85%',
          }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <View>
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', textTransform: 'uppercase', marginBottom: 4 }}>
                  AI SUGGESTIONS // ${budgetAmount}
                </Text>
                <Text style={{ fontFamily: mono, fontSize: 24, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase' }}>
                  {selectedRestaurant?.name}
                </Text>
              </View>
              <Pressable onPress={() => setModalVisible(false)} style={{ padding: 8 }}>
                <X color="#3D3830" size={24} />
              </Pressable>
            </View>

            {loadingCombos ? (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 }}>
                <ActivityIndicator size="large" color="#3D3830" />
                <Text style={{ fontFamily: mono, fontSize: 12, color: '#3D3830', textTransform: 'uppercase', letterSpacing: 2 }}>
                  CALCULATING OPTIMAL COMBOS...
                </Text>
              </View>
            ) : combos.length > 0 ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 24, paddingBottom: 40 }}>
                {combos.map((combo, idx) => (
                  <View key={idx} style={{ borderWidth: 1, borderColor: '#D2C9B3', padding: 16 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '700', color: '#3D3830', textTransform: 'uppercase', flex: 1 }}>
                        {combo.combo_name}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: '#3D3830' }}>
                        ${combo.combo_total.toFixed(2)}
                      </Text>
                    </View>

                    <View style={{ gap: 8 }}>
                      {combo.items.map((item, itemIdx) => (
                        <View key={itemIdx} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ 
                            fontFamily: mono, 
                            fontSize: 12, 
                            color: item.is_extra ? '#7A756B' : '#3D3830',
                            flex: 1,
                            paddingRight: 8
                          }}>
                            {item.is_extra ? '+ SUGGESTED: ' : '- '}{item.dish}
                          </Text>
                          <Text style={{ fontFamily: mono, fontSize: 12, color: item.is_extra ? '#7A756B' : '#3D3830' }}>
                            ${item.price.toFixed(2)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
                
                <Pressable
                  onPress={() => {
                    setModalVisible(false);
                    if (selectedRestaurant) router.push(`/restaurant/${selectedRestaurant.slug}`);
                  }}
                  style={{
                    borderWidth: 1,
                    borderColor: '#3D3830',
                    paddingVertical: 16,
                    alignItems: 'center',
                    marginTop: 8
                  }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '700', color: '#3D3830', textTransform: 'uppercase' }}>
                    VIEW FULL MENU -]
                  </Text>
                </Pressable>
              </ScrollView>
            ) : (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontFamily: mono, fontSize: 12, color: '#7A756B', textTransform: 'uppercase' }}>
                  NO COMBOS FOUND FOR THIS BUDGET.
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Platform, Modal, ActivityIndicator, Switch } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
import { WebSafeSlider } from '@/components/WebSafeSlider';
import { getWeeklySeed, seededRandom } from '@/lib/utils';
import { useTheme } from '@/context/ThemeContext';
import { blurActiveElementWeb } from '@/lib/web-a11y';
import { USER_PREFS_KEY, type UserPrefs } from '@/app/onboarding';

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
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const [budgetAmount, setBudgetAmount] = useState(50);
  const [selectedVibes, setSelectedVibes] = useState<string[]>(['COZY']);
  const [peopleCount, setPeopleCount] = useState(2);
  const [isMultiLocation, setIsMultiLocation] = useState(false);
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

    // Load onboarding prefs then fetch restaurants with vibe-aware filtering
    AsyncStorage.getItem(USER_PREFS_KEY).then(async (raw) => {
      let prefVibes: string[] = [];
      let prefBudget = 50;
      let prefPeople = 2;

      if (raw) {
        try {
          const prefs: UserPrefs = JSON.parse(raw);
          if (prefs.budget) { prefBudget = prefs.budget; setBudgetAmount(prefs.budget); }
          if (prefs.people) { prefPeople = prefs.people; setPeopleCount(prefs.people); }
          if (prefs.vibes?.length) { prefVibes = prefs.vibes; setSelectedVibes(prefs.vibes); }
        } catch { /* ignore */ }
      }

      const data = await getAllRestaurants();

      // Show vibe-matched restaurants first; fallback to top 5 if too few matches
      const lowerVibes = prefVibes.map(v => v.toLowerCase());
      const vibeMatches = lowerVibes.length > 0
        ? data.filter(r => r.vibes.some(v => lowerVibes.includes(v.toLowerCase())))
        : [];

      setSuggestions(vibeMatches.length >= 3 ? vibeMatches.slice(0, 5) : data.slice(0, 5));
    });
  }, []);

  useEffect(() => {
    if (suggestions.length === 0) return;
    
    let isActive = true;
    const fetchCombos = async () => {
      const weekSeed = getWeeklySeed();
      // Use the user's actual onboarding budget and party size
      const pregenBudget = budgetAmount;
      const pregenPeople = peopleCount;
      
      for (const r of suggestions) {
        if (!isActive) break;
        
        const cacheKey = `combos_${weekSeed}_${r.id}_${pregenBudget}_${pregenPeople}`;
        
        try {
          const cached = await AsyncStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (isActive) {
              setPregeneratedCombos(prev => ({ ...prev, [r.id]: parsed }));
            }
            continue;
          }
          
          const generated = await generateRestaurantCombos(r.name, pregenBudget, pregenPeople);
          if (isActive) {
            setPregeneratedCombos(prev => ({ ...prev, [r.id]: generated }));
            AsyncStorage.setItem(cacheKey, JSON.stringify(generated)).catch(e => console.error('Cache save error:', e));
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
    blurActiveElementWeb();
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
      const weekSeed = getWeeklySeed();
      const pregenBudget = 25;
      const pregenPeople = 1;
      const cacheKey = `combos_${weekSeed}_${restaurant.id}_${pregenBudget}_${pregenPeople}`;
      
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        setCombos(parsed);
        setPregeneratedCombos(prev => ({ ...prev, [restaurant.id]: parsed }));
        setLoadingCombos(false);
        return;
      }

      const generatedCombos = await generateRestaurantCombos(
        restaurant.name,
        pregenBudget,
        pregenPeople
      );
      setCombos(generatedCombos);
      setPregeneratedCombos(prev => ({ ...prev, [restaurant.id]: generatedCombos }));
      AsyncStorage.setItem(cacheKey, JSON.stringify(generatedCombos)).catch(e => console.error('Cache save error:', e));
    } catch (error) {
      console.error('Failed to generate combos:', error);
    } finally {
      setLoadingCombos(false);
    }
  };

  const vibeParam = selectedVibes.join(',').toLowerCase();
  const cuisineParam = selectedCuisines.join(',').toLowerCase();
  const stopsParam = isMultiLocation ? 3 : 4;
  const planUrl = `/plan?budget=${budgetAmount}&vibe=${vibeParam}&people=${peopleCount}&stops=${stopsParam}&cuisine=${cuisineParam}`;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* ── Header ── */}
      <Animated.View style={[{ paddingTop: 60, paddingBottom: 8, alignItems: 'center' }, { opacity: headerOpacity }]}>
        <Text style={{ fontFamily: mono, fontSize: 42, fontWeight: '900', color: colors.textPrimary, letterSpacing: -2, textTransform: 'uppercase' }}>
          WE OUTSIDE
        </Text>
        <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 4, marginTop: 4 }}>
          DISCOVERY ENGINE // VER 2.0.0
        </Text>
      </Animated.View>

      {/* ── [01] Budget ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text style={{ fontFamily: mono, fontSize: 24, color: colors.textPrimary, textTransform: 'uppercase', marginBottom: 12 }}>
          [01] Set the Budget
        </Text>
        <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 20, backgroundColor: colors.background }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontFamily: mono, fontSize: 28, fontWeight: '900', color: colors.textPrimary }}>
              ${budgetAmount}
            </Text>
          </View>
          <WebSafeSlider
            minimumValue={10}
            maximumValue={300}
            step={5}
            value={budgetAmount}
            onValueChange={setBudgetAmount}
            minimumTrackTintColor={colors.textSecondary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.textPrimary}
            style={{ width: '100%', height: 30 }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>$ (BROKE)</Text>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>$$$ (BALLIN')</Text>
          </View>
        </View>
      </View>

      {/* ── [02] Party Size ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ fontFamily: mono, fontSize: 24, color: colors.textPrimary, textTransform: 'uppercase' }}>
            [02] Party Size
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, textTransform: 'uppercase' }}>
              Multi-Stop
            </Text>
            <Switch
              value={isMultiLocation}
              onValueChange={setIsMultiLocation}
              trackColor={{ false: colors.border, true: colors.textPrimary }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.border}
            />
          </View>
        </View>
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
                  borderColor: colors.textPrimary,
                  backgroundColor: active ? colors.primary : colors.background,
                  alignItems: 'center',
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 18,
                  fontWeight: '700',
                  color: active ? colors.background : colors.textPrimary,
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
        <Text style={{ fontFamily: mono, fontSize: 24, color: colors.textPrimary, textTransform: 'uppercase', marginBottom: 12 }}>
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
                  borderColor: colors.textPrimary,
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  backgroundColor: active ? colors.primary : colors.background,
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: '700',
                  color: active ? colors.background : colors.textPrimary,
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
        <Text style={{ fontFamily: mono, fontSize: 24, color: colors.textPrimary, textTransform: 'uppercase', marginBottom: 12 }}>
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
                  borderColor: colors.textPrimary,
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  backgroundColor: active ? colors.primary : colors.background,
                }}
              >
                <Text style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: '700',
                  color: active ? colors.background : colors.textPrimary,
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
          <Text style={{ fontFamily: mono, fontSize: 24, color: colors.textPrimary, textTransform: 'uppercase', marginBottom: 12 }}>
            [05] Suggestions
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {suggestions.map((r, i) => (
              <AnimatedPressable 
                key={r.id} 
                entering={FadeInDown.delay(i * 100).springify()}
                onPress={() => handleRestaurantPress(r)}
              >
                <View style={{ width: 180, borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.background }}>
                  <Image source={{ uri: r.image }} style={{ width: '100%', height: 110 }} contentFit="cover" />
                  <View style={{ padding: 10, borderTopWidth: 1, borderTopColor: colors.textPrimary }}>
                    <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase' }} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginTop: 2 }} numberOfLines={1}>
                      {r.location}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary }}>{r.rating.toFixed(1)}</Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>{r.priceLevel}</Text>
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
          onPress={() => {
            blurActiveElementWeb();
            router.push(planUrl as any);
          }}
          style={{
            borderWidth: 2,
            borderColor: colors.textPrimary,
            paddingVertical: 18,
            backgroundColor: colors.textPrimary,
            alignItems: 'center',
            transform: [{ scale: pulseScale }]
          }}
        >
          <Text style={{
            fontFamily: mono,
            fontSize: 22,
            fontWeight: '900',
            color: colors.background,
            textTransform: 'uppercase',
            letterSpacing: 4,
          }}>
            GENERATE MASTER PLAN _
          </Text>
        </AnimatedPressable>
      </View>

      {/* ── Footer ── */}
      <View style={{ alignItems: 'center', marginTop: 48, paddingHorizontal: 16 }}>
        <View style={{ borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 4, marginBottom: 8 }}>
          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>ID: 0x4F2A // STATUS: STANDBY</Text>
        </View>
        <Text style={{ fontFamily: mono, fontSize: 8, color: colors.border, letterSpacing: 2, textTransform: 'uppercase' }}>
          Proprietary Interface // (C) 2026 WE OUTSIDE INC.
        </Text>
      </View>

      {/* ── Combo Popup Modal ── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => {
          blurActiveElementWeb();
          setModalVisible(false);
        }}
      >
        <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: colors.background,
            borderTopWidth: 2,
            borderLeftWidth: 2,
            borderRightWidth: 2,
            borderColor: colors.textPrimary,
            padding: 24,
            height: '85%',
          }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <View>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textTransform: 'uppercase', marginBottom: 4 }}>
                  AI SUGGESTIONS // $25 (1 PERSON)
                </Text>
                <Text style={{ fontFamily: mono, fontSize: 24, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }}>
                  {selectedRestaurant?.name}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  blurActiveElementWeb();
                  setModalVisible(false);
                }}
                style={{ padding: 8 }}
              >
                <X color={colors.textPrimary} size={24} />
              </Pressable>
            </View>

            {loadingCombos ? (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 }}>
                <ActivityIndicator size="large" color={colors.textPrimary} />
                <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>
                  CALCULATING OPTIMAL COMBOS...
                </Text>
              </View>
            ) : combos.length > 0 ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 24, paddingBottom: 40 }}>
                {combos.map((combo, idx) => (
                  <View key={idx} style={{ borderWidth: 1, borderColor: colors.border, padding: 16 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase', flex: 1 }}>
                        {combo.combo_name}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary }}>
                        ${combo.combo_total.toFixed(2)}
                      </Text>
                    </View>

                    <View style={{ gap: 8 }}>
                      {combo.items.map((item, itemIdx) => (
                        <View key={itemIdx} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 4, paddingRight: 8 }}>
                            {item.is_extra ? (
                              <Text style={{ fontFamily: mono, fontSize: 8, color: '#f87171', borderWidth: 1, borderColor: '#451a1a', backgroundColor: '#2a0808', paddingHorizontal: 4, paddingVertical: 1 }}>OVER BUDGET</Text>
                            ) : (
                              <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textPrimary }}>-</Text>
                            )}
                            <Text style={{ 
                              fontFamily: mono, 
                              fontSize: 12, 
                              color: item.is_extra ? '#f87171' : colors.textPrimary,
                              flex: 1
                            }}>
                              {item.dish}
                            </Text>
                          </View>
                          <Text style={{ fontFamily: mono, fontSize: 12, color: item.is_extra ? '#f87171' : colors.textPrimary }}>
                            {item.is_extra ? '+' : ''}${item.price.toFixed(2)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
                
                <Pressable
                  onPress={() => {
                    blurActiveElementWeb();
                    setModalVisible(false);
                    if (selectedRestaurant) router.push(`/restaurant/${selectedRestaurant.slug}`);
                  }}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    paddingVertical: 16,
                    alignItems: 'center',
                    marginTop: 8
                  }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase' }}>
                    VIEW FULL MENU -]
                  </Text>
                </Pressable>
              </ScrollView>
            ) : (
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textSecondary, textTransform: 'uppercase' }}>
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

import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Platform } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import {
  ArrowLeft, Sparkles, RefreshCw, Clock, MapPin,
  DollarSign, Lightbulb, Utensils, Check, ChevronRight,
} from 'lucide-react-native';
import Animated, { 
  useSharedValue, 
  useAnimatedStyle, 
  withSpring, 
  withRepeat, 
  withTiming, 
  withSequence,
  FadeInDown,
  FadeIn
} from 'react-native-reanimated';
import {
  generateAIPlans,
  type AIPlan,
  type ItineraryItem,
} from '@/lib/ai-planner';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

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

export default function PlanScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams();
  const budget = Number(params.budget) || 50;
  const vibe = (params.vibe as string) || '';
  const location = (params.location as string) || '';
  const transport = (params.transport as string) || 'Own car';
  const people = Number(params.people) || 2;
  const stops = Number(params.stops) || 2;
  const cuisine = (params.cuisine as string) || '';

  const [state, setState] = useState<'generating' | 'picking' | 'viewing' | 'error'>('generating');
  const [plans, setPlans] = useState<AIPlan[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    generate();
  }, []);

  async function generate() {
    setState('generating');
    setError('');
    setSelectedIdx(null);
    try {
      const result = await generateAIPlans(budget, vibe, location, transport, people, stops, cuisine);
      setPlans(result);
      setState('picking');
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong');
      setState('error');
    }
  }

  // ─── Generating ──────────────────────────────────────────────
  if (state === 'generating') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <Animated.View 
          entering={FadeIn.duration(1000)}
          style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 32, alignItems: 'center', width: '100%', backgroundColor: colors.background }}
        >
          <ActivityIndicator size="large" color={colors.textPrimary} style={{ marginBottom: 20 }} />
          <Text style={{ fontFamily: mono, fontSize: 18, color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 4, textAlign: 'center' }}>
            GENERATING...
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }}>
            Fetching context...
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 4, textAlign: 'center' }}>
            Crafting 3 distinct routes...
          </Text>
        </Animated.View>
      </View>
    );
  }

  // ─── Error ───────────────────────────────────────────────────
  if (state === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 32, alignItems: 'center', width: '100%', backgroundColor: colors.background }}>
          <Text style={{ fontFamily: mono, fontSize: 18, color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>ERROR_</Text>
          <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }}>{error}</Text>
          <Pressable
            onPress={generate}
            style={{ borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 24, paddingVertical: 10, marginTop: 16, backgroundColor: colors.textPrimary }}
          >
            <Text style={{ fontFamily: mono, fontSize: 12, color: colors.background, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 2 }}>
              RETRY
            </Text>
          </Pressable>
          <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
            <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary }}>[ GO BACK ]</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ─── Picking from 3 options ─────────────────────────────────
  if (state === 'picking') {
    const isOfflineMode = plans.some((p) => p.mode === 'offline');
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          {/* Header */}
          <View style={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={() => router.back()} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 8 }}>
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }}>
                SELECT ROUTE
              </Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>
                ${budget} · {people === 1 ? '1 PLAYER' : `${people} PLAYERS`} · {stops === 1 ? '1 STOP' : `${stops} STOPS`}
              </Text>
            </View>
            <Pressable onPress={generate} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 8 }}>
              <RefreshCw size={16} color={colors.textPrimary} />
            </Pressable>
          </View>

          <View style={{ height: 1, backgroundColor: colors.textPrimary, marginHorizontal: 16, marginBottom: 16 }} />

          {isOfflineMode && (
            <View style={{ marginHorizontal: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, letterSpacing: 1.5, textTransform: 'uppercase' }}>
                Offline Estimate Mode
              </Text>
            </View>
          )}

          {/* Option Cards */}
          {plans.map((plan, idx) => (
            <AnimatedPressable
              key={idx}
              entering={FadeInDown.delay(idx * 150).springify()}
              onPress={() => { setSelectedIdx(idx); setState('viewing'); }}
              style={{ marginHorizontal: 16, marginBottom: 16 }}
            >
              <View style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: colors.background,
                shadowColor: colors.textPrimary,
                shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 4,
              }}>
                {/* Option header */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 32, height: 32, backgroundColor: colors.textPrimary, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.background }}>
                        {String.fromCharCode(65 + idx)}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase' }} numberOfLines={1}>
                      {plan.plan_title}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>▸</Text>
                </View>

                {/* Tagline */}
                <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, fontStyle: 'italic' }}>{plan.tagline}</Text>
                </View>

                {/* Venues */}
                <View style={{ padding: 16, gap: 6 }}>
                  {plan.itinerary.map((item, i) => (
                    <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>
                        {i + 1}. {item.location}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textPrimary, fontWeight: '700' }}>
                        ${item.estimated_cost_usd}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Total */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 2 }}>TOTAL</Text>
                  <Text style={{ fontFamily: mono, fontSize: 20, fontWeight: '900', color: colors.textPrimary }}>
                    ${plan.total_estimated_spend}
                  </Text>
                </View>
              </View>
            </AnimatedPressable>
          ))}
        </ScrollView>
      </View>
    );
  }

  // ─── Viewing selected plan (Retro Itinerary) ───────────────
  const plan = plans[selectedIdx!];
  if (!plan) return null;
  const isOfflinePlan = plan.mode === 'offline';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Header */}
        <View style={{ paddingTop: 48, paddingBottom: 12, alignItems: 'center' }}>
          <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary, letterSpacing: -1, textTransform: 'uppercase' }}>
            WE OUTSIDE
          </Text>
          <View style={{ height: 1, width: '100%', backgroundColor: colors.textPrimary, marginVertical: 12 }} />
          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSemi, letterSpacing: 4 }}>
            PLAN GENERATED SUCCESSFULLY_
          </Text>
        </View>

        {/* Route Title */}
        <View style={{ paddingHorizontal: 16, marginBottom: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '700', color: colors.textPrimary, borderBottomWidth: 1, borderBottomColor: colors.textPrimary, paddingBottom: 4 }}>
              CURATED ROUTE v1.0
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => setState('picking')} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 6 }}>
                <ArrowLeft size={14} color={colors.textPrimary} />
              </Pressable>
              <Pressable onPress={generate} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 6 }}>
                <RefreshCw size={14} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>
          {isOfflinePlan && (
            <View style={{ marginTop: 10, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 10, paddingVertical: 6, alignSelf: 'flex-start' }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 1.5 }}>
                Offline Estimate Mode
              </Text>
            </View>
          )}
        </View>

        {/* Itinerary Steps */}
        <View style={{ paddingHorizontal: 16, gap: 32 }}>
          {/* Connecting line is achieved via step layout */}
          {plan.itinerary.map((item, idx) => (
            <View key={idx} style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
              {/* Step circle */}
              <View style={{
                width: 40,
                height: 40,
                backgroundColor: colors.textPrimary,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: colors.textPrimary,
              }}>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.background }}>{idx + 1}</Text>
              </View>

              {/* Content card */}
              <View style={{
                flex: 1,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: colors.background,
                shadowColor: colors.textPrimary,
                shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 4,
                padding: 16,
              }}>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', marginBottom: 6 }}>
                  {item.location}
                </Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSemi }}>
                    TIME: {item.time}
                  </Text>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSemi }}>
                    EST: ${item.estimated_cost_usd}
                  </Text>
                </View>
                <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSemi, lineHeight: 18 }}>
                  {item.activity}
                </Text>

                {/* Meal options */}
                {item.meal_options && item.meal_options.length > 0 && (
                  <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                    {item.meal_options.map((opt, oi) => (
                      <View key={oi} style={{ marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, fontWeight: '700', textTransform: 'uppercase' }}>
                            {opt.combo_name}
                          </Text>
                          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, fontWeight: '700' }}>
                            ${opt.combo_total}
                          </Text>
                        </View>
                        {opt.items.map((mi, mii) => (
                          <View key={mii} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 1, alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 4 }}>
                              {mi.is_extra ? (
                                <Text style={{ fontFamily: mono, fontSize: 8, color: '#f87171', borderWidth: 1, borderColor: '#451a1a', backgroundColor: '#2a0808', paddingHorizontal: 4, paddingVertical: 1 }}>OVER BUDGET</Text>
                              ) : (
                                <Text style={{ fontFamily: mono, fontSize: 10, color: '#777' }}>·</Text>
                              )}
                              <Text style={{ fontFamily: mono, fontSize: 10, color: mi.is_extra ? '#f87171' : '#777', flex: 1 }} numberOfLines={1}>
                                {mi.dish}
                              </Text>
                            </View>
                            <Text style={{ fontFamily: mono, fontSize: 10, color: mi.is_extra ? '#f87171' : '#777' }}>
                              {mi.is_extra ? '+' : ''}${mi.price}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>

        {/* Total Trip Damage */}
        <View style={{ alignItems: 'center', marginTop: 40 }}>
          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, letterSpacing: 4, textTransform: 'uppercase', marginBottom: 12 }}>
            Total Trip Damage
          </Text>
          <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.textPrimary, paddingVertical: 8, paddingHorizontal: 32 }}>
            <Text style={{ fontFamily: mono, fontSize: 48, fontWeight: '900', color: colors.textPrimary }}>
              ${plan.total_estimated_spend}
            </Text>
          </View>
        </View>

        {/* Pro Tip */}
        {plan.pro_tip && (
          <View style={{ marginHorizontal: 16, marginTop: 24, borderWidth: 1, borderColor: colors.border, padding: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 6 }}>
              // PRO TIP
            </Text>
            <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, lineHeight: 18 }}>
              {plan.pro_tip}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Fixed Bottom: Save Plan */}
      <View style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: 16,
        backgroundColor: colors.background,
        borderTopWidth: 1,
        borderTopColor: colors.textPrimary,
      }}>
        <AnimatedPressable
          onPress={() => router.back()}
          style={{
            backgroundColor: colors.textPrimary,
            paddingVertical: 16,
            alignItems: 'center',
            borderWidth: 2,
            borderColor: colors.textPrimary,
          }}
        >
          <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.background, textTransform: 'uppercase', letterSpacing: 4 }}>
            [ SAVE PLAN ]
          </Text>
        </AnimatedPressable>
      </View>
    </View>
  );
}

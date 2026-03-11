import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Platform } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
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
      <View style={{ flex: 1, backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <Animated.View 
          entering={FadeIn.duration(1000)}
          style={{ borderWidth: 1, borderColor: '#3D3830', padding: 32, alignItems: 'center', width: '100%', backgroundColor: '#F4F1EA' }}
        >
          <ActivityIndicator size="large" color="#3D3830" style={{ marginBottom: 20 }} />
          <Text style={{ fontFamily: mono, fontSize: 18, color: '#3D3830', textTransform: 'uppercase', letterSpacing: 4, textAlign: 'center' }}>
            GENERATING...
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', marginTop: 8, textAlign: 'center' }}>
            Fetching context...
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', marginTop: 4, textAlign: 'center' }}>
            Crafting 3 distinct routes...
          </Text>
        </Animated.View>
      </View>
    );
  }

  // ─── Error ───────────────────────────────────────────────────
  if (state === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <View style={{ borderWidth: 1, borderColor: '#3D3830', padding: 32, alignItems: 'center', width: '100%', backgroundColor: '#F4F1EA' }}>
          <Text style={{ fontFamily: mono, fontSize: 18, color: '#3D3830', textTransform: 'uppercase', letterSpacing: 2 }}>ERROR_</Text>
          <Text style={{ fontFamily: mono, fontSize: 12, color: '#7A756B', marginTop: 8, textAlign: 'center' }}>{error}</Text>
          <Pressable
            onPress={generate}
            style={{ borderWidth: 1, borderColor: '#3D3830', paddingHorizontal: 24, paddingVertical: 10, marginTop: 16, backgroundColor: '#3D3830' }}
          >
            <Text style={{ fontFamily: mono, fontSize: 12, color: '#F4F1EA', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 2 }}>
              RETRY
            </Text>
          </Pressable>
          <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
            <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B' }}>[ GO BACK ]</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ─── Picking from 3 options ─────────────────────────────────
  if (state === 'picking') {
    return (
      <View style={{ flex: 1, backgroundColor: '#F4F1EA' }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          {/* Header */}
          <View style={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={() => router.back()} style={{ borderWidth: 1, borderColor: '#3D3830', padding: 8 }}>
              <ArrowLeft size={20} color="#3D3830" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase' }}>
                SELECT ROUTE
              </Text>
              <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B' }}>
                ${budget} · {people === 1 ? '1 PLAYER' : `${people} PLAYERS`} · {stops} STOPS
              </Text>
            </View>
            <Pressable onPress={generate} style={{ borderWidth: 1, borderColor: '#3D3830', padding: 8 }}>
              <RefreshCw size={16} color="#3D3830" />
            </Pressable>
          </View>

          <View style={{ height: 1, backgroundColor: '#3D3830', marginHorizontal: 16, marginBottom: 16 }} />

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
                borderColor: '#3D3830',
                backgroundColor: '#F4F1EA',
                shadowColor: '#3D3830',
                shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 4,
              }}>
                {/* Option header */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: '#D2C9B3' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 32, height: 32, backgroundColor: '#3D3830', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#F4F1EA' }}>
                        {String.fromCharCode(65 + idx)}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '700', color: '#3D3830', textTransform: 'uppercase' }} numberOfLines={1}>
                      {plan.plan_title}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B' }}>▸</Text>
                </View>

                {/* Tagline */}
                <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', fontStyle: 'italic' }}>{plan.tagline}</Text>
                </View>

                {/* Venues */}
                <View style={{ padding: 16, gap: 6 }}>
                  {plan.itinerary.map((item, i) => (
                    <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', flex: 1 }} numberOfLines={1}>
                        {i + 1}. {item.location}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 11, color: '#3D3830', fontWeight: '700' }}>
                        ${item.estimated_cost_usd}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Total */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#D2C9B3' }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', textTransform: 'uppercase', letterSpacing: 2 }}>TOTAL</Text>
                  <Text style={{ fontFamily: mono, fontSize: 20, fontWeight: '900', color: '#3D3830' }}>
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

  return (
    <View style={{ flex: 1, backgroundColor: '#F4F1EA' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Header */}
        <View style={{ paddingTop: 48, paddingBottom: 12, alignItems: 'center' }}>
          <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: '#3D3830', letterSpacing: -1, textTransform: 'uppercase' }}>
            WE OUTSIDE
          </Text>
          <View style={{ height: 1, width: '100%', backgroundColor: '#3D3830', marginVertical: 12 }} />
          <Text style={{ fontFamily: mono, fontSize: 10, color: 'rgba(61, 56, 48, 0.5)', letterSpacing: 4 }}>
            PLAN GENERATED SUCCESSFULLY_
          </Text>
        </View>

        {/* Route Title */}
        <View style={{ paddingHorizontal: 16, marginBottom: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '700', color: '#3D3830', borderBottomWidth: 1, borderBottomColor: '#3D3830', paddingBottom: 4 }}>
              CURATED ROUTE v1.0
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => setState('picking')} style={{ borderWidth: 1, borderColor: '#3D3830', padding: 6 }}>
                <ArrowLeft size={14} color="#3D3830" />
              </Pressable>
              <Pressable onPress={generate} style={{ borderWidth: 1, borderColor: '#3D3830', padding: 6 }}>
                <RefreshCw size={14} color="#3D3830" />
              </Pressable>
            </View>
          </View>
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
                backgroundColor: '#3D3830',
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: '#3D3830',
              }}>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#F4F1EA' }}>{idx + 1}</Text>
              </View>

              {/* Content card */}
              <View style={{
                flex: 1,
                borderWidth: 1,
                borderColor: '#3D3830',
                backgroundColor: '#F4F1EA',
                shadowColor: '#3D3830',
                shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 4,
                padding: 16,
              }}>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', marginBottom: 6 }}>
                  {item.location}
                </Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: 'rgba(61, 56, 48, 0.6)' }}>
                    TIME: {item.time}
                  </Text>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: 'rgba(61, 56, 48, 0.6)' }}>
                    EST: ${item.estimated_cost_usd}
                  </Text>
                </View>
                <Text style={{ fontFamily: mono, fontSize: 11, color: 'rgba(61, 56, 48, 0.7)', lineHeight: 18 }}>
                  {item.activity}
                </Text>

                {/* Meal options */}
                {item.meal_options && item.meal_options.length > 0 && (
                  <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#D2C9B3', paddingTop: 10 }}>
                    {item.meal_options.map((opt, oi) => (
                      <View key={oi} style={{ marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                          <Text style={{ fontFamily: mono, fontSize: 10, color: '#3D3830', fontWeight: '700', textTransform: 'uppercase' }}>
                            {opt.combo_name}
                          </Text>
                          <Text style={{ fontFamily: mono, fontSize: 10, color: '#3D3830', fontWeight: '700' }}>
                            ${opt.combo_total}
                          </Text>
                        </View>
                        {opt.items.map((mi, mii) => (
                          <View key={mii} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 1 }}>
                            <Text style={{ fontFamily: mono, fontSize: 10, color: mi.is_extra ? '#7A756B' : '#777', flex: 1 }} numberOfLines={1}>
                              {mi.is_extra ? '⊕' : '·'} {mi.dish}
                            </Text>
                            <Text style={{ fontFamily: mono, fontSize: 10, color: mi.is_extra ? '#7A756B' : '#777' }}>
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
          <Text style={{ fontFamily: mono, fontSize: 10, color: '#3D3830', letterSpacing: 4, textTransform: 'uppercase', marginBottom: 12 }}>
            Total Trip Damage
          </Text>
          <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#3D3830', paddingVertical: 8, paddingHorizontal: 32 }}>
            <Text style={{ fontFamily: mono, fontSize: 48, fontWeight: '900', color: '#3D3830' }}>
              ${plan.total_estimated_spend}
            </Text>
          </View>
        </View>

        {/* Pro Tip */}
        {plan.pro_tip && (
          <View style={{ marginHorizontal: 16, marginTop: 24, borderWidth: 1, borderColor: '#D2C9B3', padding: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 6 }}>
              // PRO TIP
            </Text>
            <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', lineHeight: 18 }}>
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
        backgroundColor: '#F4F1EA',
        borderTopWidth: 1,
        borderTopColor: '#3D3830',
      }}>
        <AnimatedPressable
          onPress={() => router.back()}
          style={{
            backgroundColor: '#3D3830',
            paddingVertical: 16,
            alignItems: 'center',
            borderWidth: 2,
            borderColor: '#3D3830',
          }}
        >
          <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#F4F1EA', textTransform: 'uppercase', letterSpacing: 4 }}>
            [ SAVE PLAN ]
          </Text>
        </AnimatedPressable>
      </View>
    </View>
  );
}

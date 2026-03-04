import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Dimensions } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft, Sparkles, RefreshCw, Clock, MapPin,
  DollarSign, Lightbulb, Utensils, Check, ChevronRight,
} from 'lucide-react-native';
import {
  generateAIPlans,
  type AIPlan,
  type ItineraryItem,
} from '@/lib/ai-planner';

const OPTION_COLORS = ['#13ec5b', '#3b82f6', '#f59e0b'];
const SCREEN_WIDTH = Dimensions.get('window').width;

export default function PlanScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const budget = Number(params.budget) || 50;
  const vibe = (params.vibe as string) || '';
  const location = (params.location as string) || '';
  const transport = (params.transport as string) || 'Own car';
  const people = Number(params.people) || 2;
  const stops = Number(params.stops) || 2;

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
      const result = await generateAIPlans(budget, vibe, location, transport, people, stops);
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
      <View className="flex-1 bg-background-dark items-center justify-center px-8">
        <View className="bg-surface-dark rounded-3xl p-8 items-center border border-white/5 w-full">
          <View className="bg-primary/20 rounded-full p-4 mb-4">
            <Sparkles size={32} color="#13ec5b" />
          </View>
          <ActivityIndicator size="large" color="#13ec5b" style={{ marginBottom: 16 }} />
          <Text className="text-white font-bold text-lg mb-2">Crafting 3 options...</Text>
          <Text className="text-text-muted text-sm text-center">
            Our menu designer is pairing the best combos for your ${budget} budget.
          </Text>
        </View>
      </View>
    );
  }

  // ─── Error ───────────────────────────────────────────────────
  if (state === 'error') {
    return (
      <View className="flex-1 bg-background-dark items-center justify-center px-8">
        <View className="bg-surface-dark rounded-3xl p-8 items-center border border-white/5 w-full">
          <Utensils size={32} color="#f97316" />
          <Text className="text-white font-bold text-lg mt-3 mb-2">Oops!</Text>
          <Text className="text-text-muted text-sm text-center mb-4">{error}</Text>
          <Pressable onPress={generate} className="bg-primary rounded-2xl px-6 py-3 flex-row items-center gap-2">
            <RefreshCw size={16} color="#112217" />
            <Text className="text-background-dark font-bold">Try Again</Text>
          </Pressable>
          <Pressable onPress={() => router.back()} className="mt-3 py-2">
            <Text className="text-text-muted text-sm">Go Back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ─── Picking from 3 options ─────────────────────────────────
  if (state === 'picking') {
    return (
      <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 120 }}>
        {/* Header */}
        <View className="px-5 pt-14 pb-2 flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2">
            <ArrowLeft size={22} color="#ffffff" />
          </Pressable>
          <View className="flex-1">
            <Text className="text-lg font-bold text-white">Pick Your Plan</Text>
            <Text className="text-xs text-text-muted">${budget} · {people === 1 ? '1 person' : `${people} people`} · {stops} {stops === 1 ? 'spot' : 'spots'}</Text>
          </View>
          <Pressable onPress={generate} className="bg-surface-dark rounded-full p-2">
            <RefreshCw size={18} color="#13ec5b" />
          </Pressable>
        </View>

        <Text className="text-text-muted text-xs text-center px-5 mt-2 mb-4">
          Tap an option to see the full itinerary
        </Text>

        {/* Option Cards */}
        {plans.map((plan, idx) => {
          const accent = OPTION_COLORS[idx % OPTION_COLORS.length];
          return (
            <Pressable
              key={idx}
              onPress={() => { setSelectedIdx(idx); setState('viewing'); }}
              className="mx-5 mb-4"
            >
              <View
                className="bg-surface-dark rounded-2xl p-5 border"
                style={{ borderColor: accent + '40' }}
              >
                {/* Option badge */}
                <View className="flex-row items-center justify-between mb-3">
                  <View className="flex-row items-center gap-2">
                    <View
                      style={{ backgroundColor: accent, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ color: '#112217', fontWeight: '800', fontSize: 13 }}>{String.fromCharCode(65 + idx)}</Text>
                    </View>
                    <Text className="text-white font-bold text-base" numberOfLines={1}>{plan.plan_title}</Text>
                  </View>
                  <ChevronRight size={18} color={accent} />
                </View>

                {/* Tagline */}
                <Text style={{ color: accent }} className="text-sm font-medium mb-3">{plan.tagline}</Text>

                {/* Quick venue list */}
                {plan.itinerary.map((item, i) => (
                  <View key={i} className="flex-row items-center gap-2 mb-1.5">
                    <MapPin size={12} color="#92c9a4" />
                    <Text className="text-text-muted text-xs flex-1" numberOfLines={1}>{item.location}</Text>
                    <Text className="text-primary text-xs font-bold">${item.estimated_cost_usd}</Text>
                  </View>
                ))}

                {/* Total */}
                <View className="flex-row items-center justify-between mt-3 pt-3 border-t border-white/5">
                  <Text className="text-text-muted text-xs">Total</Text>
                  <Text className="text-primary font-bold text-lg">${plan.total_estimated_spend}</Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  }

  // ─── Viewing selected plan ──────────────────────────────────
  const plan = plans[selectedIdx!];
  if (!plan) return null;

  const overBudget = plan.total_estimated_spend > budget;
  const accent = OPTION_COLORS[selectedIdx! % OPTION_COLORS.length];

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 120 }}>
      {/* Header */}
      <View className="px-5 pt-14 pb-2 flex-row items-center gap-3">
        <Pressable onPress={() => setState('picking')} className="bg-surface-dark rounded-full p-2">
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Sparkles size={16} color={accent} />
            <Text className="text-lg font-bold text-white" numberOfLines={1}>
              {plan.plan_title}
            </Text>
          </View>
          <Text className="text-xs text-text-muted">{plan.tagline}</Text>
        </View>
        <Pressable onPress={() => setState('picking')} className="bg-surface-dark rounded-full p-2">
          <Text className="text-primary text-xs font-bold">All 3</Text>
        </Pressable>
      </View>

      {/* Budget Bar */}
      <View className="mx-5 mt-3 mb-5 bg-surface-dark rounded-2xl p-4 border border-white/5">
        <View className="flex-row justify-between items-center mb-1">
          <Text className="text-text-muted text-sm font-medium">Total Spend</Text>
          <View className="flex-row items-baseline gap-1">
            <Text className={`text-2xl font-bold ${overBudget ? 'text-red-400' : 'text-primary'}`}>
              ${plan.total_estimated_spend}
            </Text>
            <Text className="text-text-muted text-xs">/ ${budget}</Text>
          </View>
        </View>
        <View className="h-2.5 bg-black/40 rounded-full overflow-hidden mt-2">
          <View
            className="h-full rounded-full"
            style={{
              width: `${Math.min((plan.total_estimated_spend / budget) * 100, 100)}%`,
              backgroundColor: overBudget ? '#f87171' : accent,
            }}
          />
        </View>
        <Text className="text-[10px] text-text-muted mt-1.5">
          All costs for {people === 1 ? '1 person' : `${people} people`} incl. tips & transport
        </Text>
      </View>

      {/* Itinerary Timeline */}
      <View className="px-5">
        <Text className="text-lg font-bold text-white mb-4">Your Itinerary</Text>

        {plan.itinerary.map((item, idx) => {
          const isLast = idx === plan.itinerary.length - 1;
          const colors = ['#13ec5b', '#3b82f6', '#fcd116', '#f97316', '#a78bfa'];
          const dotColor = colors[idx % colors.length];

          return (
            <View key={idx} className="flex-row items-start gap-4">
              {/* Timeline dot + connector */}
              <View className="items-center" style={{ width: 40 }}>
                <View
                  style={{
                    backgroundColor: dotColor,
                    width: 40, height: 40, borderRadius: 20,
                    alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <Clock size={18} color="#112217" />
                </View>
                {!isLast && (
                  <View style={{ width: 2, flex: 1, minHeight: 24, backgroundColor: '#1a2f23', marginTop: 4 }} />
                )}
              </View>

              {/* Content card */}
              <View className="flex-1 pb-6">
                {/* Time badge */}
                <View
                  className="self-start px-3 py-1 rounded-full mb-2"
                  style={{ backgroundColor: dotColor + '22' }}
                >
                  <Text style={{ color: dotColor, fontSize: 12, fontWeight: '700' }}>
                    {item.time}
                  </Text>
                </View>

                <View className="bg-surface-dark rounded-2xl p-4 border border-white/5">
                  {/* Location */}
                  <View className="flex-row items-center gap-1.5 mb-2">
                    <MapPin size={14} color={dotColor} />
                    <Text style={{ color: dotColor }} className="text-sm font-bold">
                      {item.location}
                    </Text>
                  </View>

                  {/* Activity */}
                  <Text className="text-white text-sm leading-5 mb-3">
                    {item.activity}
                  </Text>

                  {/* Meal Options */}
                  {item.meal_options && item.meal_options.length > 0 && (
                    <View className="mb-3">
                      <Text className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2">Menu Options</Text>
                      {item.meal_options.map((opt, oi) => (
                        <View key={oi} className="bg-black/20 rounded-xl p-3 mb-2">
                          <View className="flex-row justify-between items-center mb-2">
                            <Text className="text-white text-xs font-bold">{opt.combo_name}</Text>
                            <Text className="text-primary text-xs font-bold">${opt.combo_total}</Text>
                          </View>
                          {opt.items.map((mi, mii) => (
                            <View key={mii} className={`flex-row justify-between items-center mb-0.5 ${mi.is_extra ? 'mt-0.5 pt-0.5 border-t border-amber-500/20' : ''}`}>
                              <Text className={`${mi.is_extra ? 'text-amber-400/80' : 'text-text-muted'} text-xs flex-1`} numberOfLines={1}>{mi.is_extra ? '⊕' : '•'} {mi.dish}</Text>
                              <Text className={`${mi.is_extra ? 'text-amber-400 font-semibold' : 'text-text-muted'} text-xs ml-2`}>{mi.is_extra ? '+' : ''}${mi.price}</Text>
                            </View>
                          ))}
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Cost */}
                  <View className="flex-row items-center gap-1.5 self-end">
                    <DollarSign size={13} color="#92c9a4" />
                    <Text className="text-primary font-bold text-sm">
                      ${item.estimated_cost_usd}
                    </Text>
                    <Text className="text-text-muted text-[10px]">for {people}</Text>
                  </View>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {/* Pro Tip */}
      {plan.pro_tip && (
        <View className="mx-5 mt-4 mb-6 bg-surface-dark rounded-2xl p-4 border border-white/5">
          <View className="flex-row items-center gap-2 mb-2">
            <Lightbulb size={16} color="#fcd116" />
            <Text className="text-white font-bold text-sm">Pro Tip</Text>
          </View>
          <Text className="text-text-muted text-sm leading-5">{plan.pro_tip}</Text>
        </View>
      )}
    </ScrollView>
  );
}

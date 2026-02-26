import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, TextInput } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft, Sparkles, Key, RefreshCw, Clock, MapPin,
  DollarSign, Lightbulb, Utensils,
} from 'lucide-react-native';
import {
  generateAIPlan,
  getApiKey,
  setApiKey,
  type AIPlan,
  type ItineraryItem,
} from '@/lib/ai-planner';

export default function PlanScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const budget = Number(params.budget) || 50;
  const vibe = (params.vibe as string) || '';
  const location = (params.location as string) || '';
  const transport = (params.transport as string) || 'Own car';

  const [state, setState] = useState<'loading' | 'needKey' | 'generating' | 'ready' | 'error'>('loading');
  const [plan, setPlan] = useState<AIPlan | null>(null);
  const [error, setError] = useState('');
  const [keyInput, setKeyInput] = useState('');

  useEffect(() => {
    (async () => {
      const key = await getApiKey();
      if (key) {
        generate();
      } else {
        setState('needKey');
      }
    })();
  }, []);

  async function generate() {
    setState('generating');
    setError('');
    try {
      const result = await generateAIPlan(budget, vibe, location, transport);
      setPlan(result);
      setState('ready');
    } catch (err: any) {
      if (err?.message === 'NO_API_KEY') {
        setState('needKey');
      } else {
        setError(err?.message ?? 'Something went wrong');
        setState('error');
      }
    }
  }

  async function handleSaveKey() {
    if (!keyInput.trim()) return;
    await setApiKey(keyInput.trim());
    generate();
  }

  // ─── API Key Screen ──────────────────────────────────────────
  if (state === 'needKey') {
    return (
      <View className="flex-1 bg-background-dark px-5 pt-14">
        <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2 self-start mb-6">
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <View className="items-center mb-8">
          <View className="bg-primary/20 rounded-full p-4 mb-4">
            <Key size={32} color="#13ec5b" />
          </View>
          <Text className="text-xl font-bold text-white mb-2">Gemini API Key Required</Text>
          <Text className="text-text-muted text-sm text-center">
            We use Google Gemini AI to curate date plans that respect your budget. Enter your API key to continue.
          </Text>
        </View>
        <TextInput
          className="bg-surface-dark border border-white/10 rounded-2xl px-4 py-3.5 text-white text-sm mb-4"
          placeholder="Paste your Gemini API key..."
          placeholderTextColor="#92c9a4"
          value={keyInput}
          onChangeText={setKeyInput}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <Pressable onPress={handleSaveKey} className="bg-primary rounded-2xl py-4 items-center">
          <Text className="text-background-dark font-bold text-base">Save & Generate Plan</Text>
        </Pressable>
        <Text className="text-text-muted text-xs text-center mt-4">
          Get a free key at ai.google.dev
        </Text>
      </View>
    );
  }

  // ─── Generating ──────────────────────────────────────────────
  if (state === 'loading' || state === 'generating') {
    return (
      <View className="flex-1 bg-background-dark items-center justify-center px-8">
        <View className="bg-surface-dark rounded-3xl p-8 items-center border border-white/5 w-full">
          <View className="bg-primary/20 rounded-full p-4 mb-4">
            <Sparkles size={32} color="#13ec5b" />
          </View>
          <ActivityIndicator size="large" color="#13ec5b" style={{ marginBottom: 16 }} />
          <Text className="text-white font-bold text-lg mb-2">AI is curating your date...</Text>
          <Text className="text-text-muted text-sm text-center">
            Finding the perfect spots in Harare for your ${budget} budget.
            {vibe ? ` Vibe: ${vibe}.` : ''}
            {location ? ` Near ${location}.` : ''}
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

  if (!plan) return null;

  // ─── Plan Ready ──────────────────────────────────────────────
  const overBudget = plan.total_estimated_spend > budget;

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 120 }}>
      {/* Header */}
      <View className="px-5 pt-14 pb-2 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2">
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Sparkles size={16} color="#13ec5b" />
            <Text className="text-lg font-bold text-white" numberOfLines={1}>
              {plan.plan_title}
            </Text>
          </View>
          <Text className="text-xs text-text-muted">AI curated · ${budget} budget</Text>
        </View>
        <Pressable onPress={generate} className="bg-surface-dark rounded-full p-2">
          <RefreshCw size={18} color="#13ec5b" />
        </Pressable>
      </View>

      {/* Vibe Summary */}
      <View className="mx-5 mt-2 mb-4 bg-primary/10 rounded-2xl p-4 border border-primary/20">
        <Text className="text-primary text-sm font-medium">{plan.vibe_summary}</Text>
      </View>

      {/* Budget Bar */}
      <View className="mx-5 mb-6 bg-surface-dark rounded-2xl p-4 border border-white/5">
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
              backgroundColor: overBudget ? '#f87171' : '#13ec5b',
            }}
          />
        </View>
        <Text className="text-[10px] text-text-muted mt-1.5">
          Includes transport, tips, and all costs for 2 people
        </Text>
      </View>

      {/* Itinerary Timeline */}
      <View className="px-5">
        <Text className="text-lg font-bold text-white mb-4">Your Itinerary</Text>

        {plan.itinerary.map((item, idx) => {
          const isLast = idx === plan.itinerary.length - 1;
          // Cycle through accent colors
          const colors = ['#13ec5b', '#3b82f6', '#fcd116', '#f97316', '#a78bfa'];
          const accent = colors[idx % colors.length];

          return (
            <View key={idx} className="flex-row items-start gap-4">
              {/* Timeline dot + connector */}
              <View className="items-center" style={{ width: 40 }}>
                <View
                  style={{
                    backgroundColor: accent,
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
                  style={{ backgroundColor: accent + '22' }}
                >
                  <Text style={{ color: accent, fontSize: 12, fontWeight: '700' }}>
                    {item.time}
                  </Text>
                </View>

                <View className="bg-surface-dark rounded-2xl p-4 border border-white/5">
                  {/* Location */}
                  <View className="flex-row items-center gap-1.5 mb-2">
                    <MapPin size={14} color={accent} />
                    <Text style={{ color: accent }} className="text-sm font-bold">
                      {item.location}
                    </Text>
                  </View>

                  {/* Activity */}
                  <Text className="text-white text-sm leading-5 mb-3">
                    {item.activity}
                  </Text>

                  {/* Cost */}
                  <View className="flex-row items-center gap-1.5 self-end">
                    <DollarSign size={13} color="#92c9a4" />
                    <Text className="text-primary font-bold text-sm">
                      ${item.estimated_cost_usd}
                    </Text>
                    <Text className="text-text-muted text-[10px]">for 2</Text>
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

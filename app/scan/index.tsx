import { useState, useMemo } from 'react';
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, AlertTriangle, DollarSign, Utensils, Send } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';

interface ScannedItem {
  name: string;
  price: number;
  category: string;
}

// Fallback mock data when navigated to directly (no scan params)
const FALLBACK: { restaurant: string; items: ScannedItem[] } = {
  restaurant: 'News Cafe - Borrowdale',
  items: [
    { name: 'Grilled Chicken Burger', price: 8.50, category: 'Main' },
    { name: 'Sweet Potato Fries', price: 3.50, category: 'Side' },
    { name: 'Strawberry Milkshake', price: 4.00, category: 'Drink' },
    { name: 'Caesar Salad', price: 7.00, category: 'Starter' },
  ],
};

export default function ScanResultsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ restaurant?: string; items?: string }>();
  const [submitting, setSubmitting] = useState(false);

  const restaurantName = params.restaurant ?? FALLBACK.restaurant;
  const items: ScannedItem[] = useMemo(() => {
    if (params.items) {
      try { return JSON.parse(params.items); } catch { /* fall through */ }
    }
    return FALLBACK.items;
  }, [params.items]);

  const totalDetected = items.reduce((s, i) => s + (i.price ?? 0), 0);
  const budgetFit = totalDetected <= 25;

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const { error } = await supabase.from('submissions').insert({
        name: restaurantName,
        source: 'menu_scan',
        menu_data: { items },
      });

      if (error) throw error;

      Alert.alert('Submitted!', 'Menu data sent for review. Thanks for contributing!', [
        { text: 'OK', onPress: () => router.push('/') },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Submission failed. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="px-5 pt-14 pb-4 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2">
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <Text className="text-xl font-bold text-white flex-1">Scan Results</Text>
      </View>

      <View className="px-5 gap-5">
        {/* Summary Card */}
        <View className="bg-surface-dark rounded-2xl p-5 border border-white/5">
          <View className="flex-row items-center gap-2 mb-4">
            <Utensils size={18} color="#13ec5b" />
            <Text className="text-lg font-bold text-white">{restaurantName}</Text>
          </View>
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-sm text-slate-400">Total Detected</Text>
            <Text className="text-2xl font-bold text-white">${totalDetected.toFixed(2)}</Text>
          </View>
          <View className={`flex-row items-center gap-2 px-3 py-2 rounded-xl ${budgetFit ? 'bg-primary/10' : 'bg-accent-red/10'}`}>
            {budgetFit ? (
              <>
                <Check size={16} color="#13ec5b" />
                <Text className="text-primary text-sm font-medium">Fits your $25 budget!</Text>
              </>
            ) : (
              <>
                <AlertTriangle size={16} color="#ce1126" />
                <Text className="text-accent-red text-sm font-medium">Over budget</Text>
              </>
            )}
          </View>
        </View>

        {/* Items List */}
        <View>
          <Text className="text-lg font-bold text-white mb-3">Menu Items Found ({items.length})</Text>
          <View className="gap-2">
            {items.map((item, idx) => (
              <View key={`scan-item-${idx}`} className="bg-surface-dark rounded-xl p-4 border border-white/5 flex-row justify-between items-center">
                <View className="flex-1">
                  <Text className="text-white font-medium text-sm">{item.name}</Text>
                  <Text className="text-text-muted text-xs mt-0.5">{item.category}</Text>
                </View>
                <View className="flex-row items-center gap-1">
                  <DollarSign size={14} color="#13ec5b" />
                  <Text className="text-primary font-bold text-sm">{(item.price ?? 0).toFixed(2)}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Actions */}
        <View className="gap-3">
          <Pressable
            onPress={handleSubmit}
            disabled={submitting}
            className={`rounded-xl py-4 items-center flex-row justify-center gap-2 ${submitting ? 'bg-primary/50' : 'bg-primary'}`}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#112217" />
            ) : (
              <>
                <Send size={18} color="#112217" />
                <Text className="text-background-dark font-bold text-base">Submit Menu Data</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push('/')}
            className="bg-surface-dark border border-white/10 rounded-xl py-4 items-center"
          >
            <Text className="text-white font-bold text-base">Back to Discover</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

import { useState, useMemo } from 'react';
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, Platform } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, AlertTriangle, Utensils, Send } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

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
  const { colors, isDark } = useTheme();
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
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: colors.border,
      }}>
        <Pressable
          onPress={() => router.back()}
          style={{ borderWidth: 1, borderColor: colors.border, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <ArrowLeft size={16} color={colors.textPrimary} />
        </Pressable>
        <View>
          <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, letterSpacing: 3, textTransform: 'uppercase', marginBottom: 2 }}>// scan</Text>
          <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>SCAN RESULTS</Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 16 }}>

        {/* Summary Card */}
        <View style={{ borderWidth: 1, borderColor: colors.border, padding: 16 }}>
          <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, letterSpacing: 3, textTransform: 'uppercase', marginBottom: 12 }}>[01] RESTAURANT</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Utensils size={14} color={colors.textPrimary} />
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 1, flex: 1 }} numberOfLines={1}>{restaurantName}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 2, textTransform: 'uppercase' }}>TOTAL DETECTED</Text>
            <Text style={{ fontFamily: mono, fontSize: 26, fontWeight: '900', color: colors.textPrimary }}>${totalDetected.toFixed(2)}</Text>
          </View>
          <View style={{
            flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10,
            borderWidth: 1, borderColor: colors.border,
            backgroundColor: budgetFit ? '#0a0a0a' : colors.surface,
          }}>
            {budgetFit ? (
              <>
                <Check size={14} color={colors.textPrimary} />
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textPrimary, letterSpacing: 2 }}>FITS YOUR $25 BUDGET</Text>
              </>
            ) : (
              <>
                <AlertTriangle size={14} color={colors.textPrimary} />
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textPrimary, letterSpacing: 2 }}>OVER BUDGET</Text>
              </>
            )}
          </View>
        </View>

        {/* Items List */}
        <View>
          <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, letterSpacing: 3, textTransform: 'uppercase', marginBottom: 12 }}>
            [02] MENU ITEMS FOUND ({items.length})
          </Text>
          <View style={{ gap: 6 }}>
            {items.map((item, idx) => (
              <View
                key={`scan-item-${idx}`}
                style={{
                  borderWidth: 1, borderColor: colors.border, padding: 12,
                  flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                }}
              >
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 1 }}>{item.name}</Text>
                  <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 1, marginTop: 2 }}>{item.category.toUpperCase()}</Text>
                </View>
                <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: '900', color: colors.textPrimary }}>${(item.price ?? 0).toFixed(2)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Actions */}
        <View style={{ gap: 10, marginTop: 8 }}>
          <Pressable
            onPress={handleSubmit}
            disabled={submitting}
            style={{
              backgroundColor: colors.textPrimary, padding: 18,
              alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10,
              opacity: submitting ? 0.5 : 1,
              shadowColor: colors.textPrimary, shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0,
            }}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={colors.background} />
            ) : (
              <>
                <Send size={16} color={colors.background} />
                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, textTransform: 'uppercase', letterSpacing: 3 }}>SUBMIT MENU DATA</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push('/')}
            style={{ borderWidth: 1, borderColor: colors.border, padding: 18, alignItems: 'center' }}
          >
            <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 3 }}>BACK TO DISCOVER</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

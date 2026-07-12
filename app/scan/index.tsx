import { useState, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  Check,
  AlertTriangle,
  Utensils,
  Send,
} from "lucide-react-native";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/context/ThemeContext";
import { SoftCard } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

interface ScannedItem {
  name: string;
  price: number;
  category: string;
}

// Fallback mock data when navigated to directly (no scan params)
const FALLBACK: { restaurant: string; items: ScannedItem[] } = {
  restaurant: "News Cafe - Borrowdale",
  items: [
    { name: "Grilled Chicken Burger", price: 8.5, category: "Main" },
    { name: "Sweet Potato Fries", price: 3.5, category: "Side" },
    { name: "Strawberry Milkshake", price: 4.0, category: "Drink" },
    { name: "Caesar Salad", price: 7.0, category: "Starter" },
  ],
};

export default function ScanResultsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ restaurant?: string; items?: string }>();
  const [submitting, setSubmitting] = useState(false);

  const restaurantName = params.restaurant ?? FALLBACK.restaurant;
  const items: ScannedItem[] = useMemo(() => {
    if (params.items) {
      try {
        return JSON.parse(params.items);
      } catch {
        /* fall through */
      }
    }
    return FALLBACK.items;
  }, [params.items]);

  const totalDetected = items.reduce((s, i) => s + (i.price ?? 0), 0);
  const budgetFit = totalDetected <= 25;
  const fitColor = budgetFit ? colors.primary : colors.accent;

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const { error } = await (supabase as any).from("submissions").insert({
        name: restaurantName,
        source: "menu_scan",
        menu_data: { items },
      });
      if (error) throw error;
      Alert.alert("Submitted!", "Menu data sent for review. Thanks for contributing!", [
        { text: "OK", onPress: () => (router.canGoBack() ? router.back() : router.push("/")) },
      ]);
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Submission failed. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16 }}>
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
          style={{
            width: 36,
            height: 36,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            ...SOFT_SHADOW_SM,
          }}
        >
          <ArrowLeft size={16} color={colors.textPrimary} />
        </Pressable>
        <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary }}>
          Scan results
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 4, gap: 22 }}>
        {/* Summary Card */}
        <SoftCard contentStyle={{ padding: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                backgroundColor: `${colors.accent}14`,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Utensils size={16} color={colors.accent} />
            </View>
            <Text
              style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary, flex: 1 }}
              numberOfLines={1}
            >
              {restaurantName}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
            <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>
              Total detected
            </Text>
            <Text style={{ fontFamily: serif, fontSize: 28, fontWeight: "700", color: colors.accent }}>
              ${totalDetected.toFixed(2)}
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingVertical: 9,
              paddingHorizontal: 12,
              borderRadius: RADIUS.soft,
              backgroundColor: `${fitColor}16`,
            }}
          >
            {budgetFit ? <Check size={14} color={fitColor} /> : <AlertTriangle size={14} color={fitColor} />}
            <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: fitColor }}>
              {budgetFit ? "Fits your $25 budget" : "Over budget"}
            </Text>
          </View>
        </SoftCard>

        {/* Items List */}
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary }}>
              Menu items found ({items.length})
            </Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>
          <SoftCard contentStyle={{ paddingHorizontal: 18, paddingVertical: 4 }}>
            {items.map((item, idx) => (
              <View
                key={`scan-item-${idx}`}
                style={{
                  paddingVertical: 12,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottomWidth: idx === items.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                }}
              >
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "600", color: colors.textPrimary }}>
                    {item.name}
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                    {item.category}
                  </Text>
                </View>
                <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: colors.accent }}>
                  ${(item.price ?? 0).toFixed(2)}
                </Text>
              </View>
            ))}
          </SoftCard>
        </View>

        {/* Actions */}
        <View style={{ gap: 12 }}>
          <Pressable
            onPress={submitting ? undefined : () => { tapHaptic().catch(() => {}); handleSubmit(); }}
            style={({ pressed }) => ({
              borderRadius: RADIUS.xl,
              backgroundColor: colors.accent,
              paddingVertical: 15,
              alignItems: "center",
              flexDirection: "row",
              justifyContent: "center",
              gap: 10,
              opacity: submitting ? 0.6 : pressed ? 0.85 : 1,
              ...SOFT_SHADOW_SM,
              shadowColor: colors.accent,
              shadowOpacity: 0.35,
            })}
          >
            {submitting ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Send size={15} color="#FFFFFF" />}
            <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
              Submit menu data
            </Text>
          </Pressable>

          <Pressable
            onPress={() => { tapHaptic().catch(() => {}); router.canGoBack() ? router.back() : router.push("/"); }}
            style={({ pressed }) => ({
              borderRadius: RADIUS.xl,
              borderWidth: 1,
              borderColor: colors.border,
              paddingVertical: 14,
              alignItems: "center",
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: colors.textPrimary }}>
              Go back
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

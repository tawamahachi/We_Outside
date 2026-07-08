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
import { OffsetShadowCard, ScanlineOverlay } from "@/components/ui";
import { mono, TRACK, DEPTH } from "@/lib/design";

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

  const label = (t: string) => (
    <Text style={{ fontFamily: mono, fontSize: 9, color: colors.accent, letterSpacing: TRACK.wide, textTransform: "uppercase", marginBottom: 12 }}>
      {t}
    </Text>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Pressable
          onPress={() => router.back()}
          style={{ borderWidth: 1.5, borderColor: colors.textPrimary, borderRadius: 4, width: 38, height: 38, alignItems: "center", justifyContent: "center" }}
        >
          <ArrowLeft size={16} color={colors.textPrimary} />
        </Pressable>
        <View>
          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.accent, letterSpacing: TRACK.wide, textTransform: "uppercase", marginBottom: 3 }}>
            // scan
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: "900", color: colors.textPrimary, textTransform: "uppercase", letterSpacing: TRACK.tight }}>
            SCAN RESULTS
          </Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 18 }}>
        {/* Summary Card */}
        <OffsetShadowCard depth={DEPTH.sm} fill={colors.surface} contentStyle={{ padding: 16, overflow: "hidden" }}>
          <ScanlineOverlay opacity={0.04} />
          {label("[01] Restaurant")}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <Utensils size={14} color={colors.accent} />
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: "900", color: colors.textPrimary, textTransform: "uppercase", letterSpacing: 1, flex: 1 }} numberOfLines={1}>
              {restaurantName}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 2, textTransform: "uppercase" }}>
              Total Detected
            </Text>
            <Text style={{ fontFamily: mono, fontSize: 26, fontWeight: "900", color: colors.accent }}>
              ${totalDetected.toFixed(2)}
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              padding: 10,
              borderRadius: 4,
              borderWidth: 1,
              borderColor: budgetFit ? "#22c55e" : "#e0894a",
              backgroundColor: budgetFit ? "#22c55e18" : "#e0894a18",
            }}
          >
            {budgetFit ? <Check size={14} color="#22c55e" /> : <AlertTriangle size={14} color="#e0894a" />}
            <Text style={{ fontFamily: mono, fontSize: 9, color: budgetFit ? "#22c55e" : "#e0894a", letterSpacing: 2, fontWeight: "700" }}>
              {budgetFit ? "FITS YOUR $25 BUDGET" : "OVER BUDGET"}
            </Text>
          </View>
        </OffsetShadowCard>

        {/* Items List */}
        <View>
          {label(`[02] Menu Items Found (${items.length})`)}
          <View style={{ gap: 8 }}>
            {items.map((item, idx) => (
              <View
                key={`scan-item-${idx}`}
                style={{
                  borderWidth: 1.5,
                  borderColor: colors.textPrimary,
                  borderRadius: 6,
                  backgroundColor: colors.surface,
                  padding: 12,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: "700", color: colors.textPrimary, textTransform: "uppercase", letterSpacing: 1 }}>
                    {item.name}
                  </Text>
                  <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 1, marginTop: 3 }}>
                    {item.category.toUpperCase()}
                  </Text>
                </View>
                <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: "900", color: colors.accent }}>
                  ${(item.price ?? 0).toFixed(2)}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Actions */}
        <View style={{ gap: 12, marginTop: 8 }}>
          <OffsetShadowCard
            depth={DEPTH.md}
            fill={colors.textPrimary}
            shadowColor={colors.accent}
            onPress={submitting ? () => {} : handleSubmit}
            contentStyle={{ paddingVertical: 16, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 10, opacity: submitting ? 0.6 : 1 }}
          >
            {submitting ? <ActivityIndicator size="small" color={colors.background} /> : <Send size={16} color={colors.background} />}
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: "900", color: colors.background, textTransform: "uppercase", letterSpacing: TRACK.label }}>
              Submit Menu Data
            </Text>
          </OffsetShadowCard>

          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.push("/"))}
            style={{ borderWidth: 1.5, borderColor: colors.textPrimary, borderRadius: 6, padding: 16, alignItems: "center" }}
          >
            <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: "700", color: colors.textPrimary, textTransform: "uppercase", letterSpacing: TRACK.label }}>
              Go Back
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

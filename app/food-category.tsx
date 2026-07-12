import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, Star, CheckCircle2, AlertCircle } from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import {
  getRestaurantsByFoodCategory,
  venueImageSource,
  type FoodCategoryResult,
} from "@/lib/restaurants";
import { useTheme } from "@/context/ThemeContext";
import { trackEvent } from "@/lib/analytics";
import { brandMedia } from "@/lib/brand-assets";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

/** Maps category key → display label + emoji */
const CATEGORY_META: Record<string, { label: string; emoji: string }> = {
  pizza:       { label: "Pizza",           emoji: "🍕" },
  burgers:     { label: "Burgers",         emoji: "🍔" },
  sushi:       { label: "Sushi",           emoji: "🍣" },
  steak:       { label: "Steak & Grill",   emoji: "🥩" },
  chicken:     { label: "Chicken",         emoji: "🍗" },
  salads:      { label: "Salads",          emoji: "🥗" },
  pasta:       { label: "Pasta",           emoji: "🍝" },
  wraps:       { label: "Wraps",           emoji: "🌮" },
  desserts:    { label: "Desserts",        emoji: "🍰" },
  coffee:      { label: "Coffee & Drinks", emoji: "☕" },
  noodles:     { label: "Noodles & Rice",  emoji: "🍜" },
  traditional: { label: "Traditional",    emoji: "🥘" },
};

export default function FoodCategoryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { category, budget: budgetParam } = useLocalSearchParams<{
    category: string;
    budget: string;
  }>();

  const budget = Number(budgetParam ?? "30");
  const meta = CATEGORY_META[category ?? ""] ?? {
    label: category ?? "Food",
    emoji: "🍽️",
  };

  const [results, setResults] = useState<FoodCategoryResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!category) return;
    setLoading(true);
    setError("");
    try {
      const data = await getRestaurantsByFoodCategory(category, budget);
      setResults(data);
      trackEvent("food_category_viewed", {
        category,
        budget,
        result_count: data.length,
        fit_count: data.filter((r) => r.fitsBudget).length,
      }).catch(() => {});
    } catch (e: any) {
      setError(e?.message ?? "Failed to load results.");
    } finally {
      setLoading(false);
    }
  }, [category, budget]);

  useEffect(() => {
    load();
  }, [load]);

  const fitCount = results.filter((r) => r.fitsBudget).length;
  const overCount = results.length - fitCount;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* ── Header ── */}
      <View style={{ paddingTop: 56, paddingBottom: 16, paddingHorizontal: 20 }}>
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
          style={{
            width: 36,
            height: 36,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            marginBottom: 16,
            ...SOFT_SHADOW_SM,
          }}
          hitSlop={12}
        >
          <ArrowLeft size={16} color={colors.textPrimary} />
        </Pressable>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          {brandMedia.food[category ?? ""] ? (
            <View
              style={{
                borderRadius: RADIUS.soft,
                overflow: "hidden",
                backgroundColor: colors.surface,
                ...SOFT_SHADOW_SM,
              }}
            >
              <Image
                source={brandMedia.food[category ?? ""]}
                style={{ width: 64, height: 64 }}
                contentFit="cover"
              />
            </View>
          ) : (
            <Text style={{ fontSize: 36 }}>{meta.emoji}</Text>
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: serif, fontSize: 24, fontWeight: "600", color: colors.textPrimary }}>
              {meta.label}
            </Text>
            <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
              Budget · ${budget} per person
            </Text>
          </View>
        </View>

        {/* Budget summary badges */}
        {!loading && results.length > 0 && (
          <View style={{ flexDirection: "row", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            {fitCount > 0 && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  borderRadius: RADIUS.pill,
                  backgroundColor: `${colors.primary}1A`,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <CheckCircle2 size={11} color={colors.primary} />
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.primary, fontWeight: "700" }}>
                  {fitCount} within budget
                </Text>
              </View>
            )}
            {overCount > 0 && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <AlertCircle size={11} color={colors.textSecondary} />
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                  {overCount} over budget
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* ── Body ── */}
      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>
            Scanning menus…
          </Text>
        </View>
      ) : error ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
          <Text
            style={{
              fontFamily: sans,
              fontSize: 13,
              color: colors.textSecondary,
              textAlign: "center",
              lineHeight: 20,
            }}
          >
            {error}
          </Text>
          <Pressable
            onPress={load}
            style={{
              marginTop: 16,
              borderRadius: RADIUS.xl,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: 22,
              paddingVertical: 9,
            }}
          >
            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: colors.textPrimary }}>
              Retry
            </Text>
          </Pressable>
        </View>
      ) : results.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
          <Text style={{ fontSize: 48, marginBottom: 16 }}>{meta.emoji}</Text>
          <Text
            style={{
              fontFamily: serif,
              fontSize: 18,
              fontWeight: "600",
              color: colors.textPrimary,
              textAlign: "center",
              marginBottom: 8,
            }}
          >
            No {meta.label.toLowerCase()} found
          </Text>
          <Text
            style={{
              fontFamily: sans,
              fontSize: 13,
              color: colors.textSecondary,
              textAlign: "center",
              lineHeight: 19,
            }}
          >
            No restaurants currently have {meta.label.toLowerCase()} on their
            menus. Try a different category or increase your budget.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {results.map((r, i) => (
            <Animated.View
              key={r.restaurantId}
              entering={FadeInDown.delay(i * 60).springify()}
            >
              <Pressable
                onPress={() => {
                  tapHaptic().catch(() => {});
                  trackEvent("food_category_restaurant_tapped", {
                    category,
                    restaurant: r.restaurantName,
                    fits_budget: r.fitsBudget,
                  }).catch(() => {});
                  router.push(`/restaurant/${r.slug}`);
                }}
                style={({ pressed }) => ({
                  borderRadius: RADIUS.xl,
                  backgroundColor: colors.surface,
                  flexDirection: "row",
                  overflow: "hidden",
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                  ...SOFT_SHADOW_SM,
                })}
              >
                {/* Thumbnail */}
                <Image
                  source={venueImageSource(r.image)}
                  style={{ width: 92, height: "100%", minHeight: 92 }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={200}
                />

                {/* Info */}
                <View style={{ flex: 1, padding: 14 }}>
                  {/* Name + budget badge */}
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: serif,
                        fontSize: 16,
                        fontWeight: "600",
                        color: colors.textPrimary,
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {r.restaurantName}
                    </Text>
                    <View
                      style={{
                        borderRadius: RADIUS.pill,
                        backgroundColor: r.fitsBudget ? `${colors.primary}1A` : colors.background,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        flexShrink: 0,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: sans,
                          fontSize: 10,
                          color: r.fitsBudget ? colors.primary : colors.textSecondary,
                          fontWeight: "700",
                        }}
                      >
                        {r.fitsBudget ? "Fits" : "Over"}
                      </Text>
                    </View>
                  </View>

                  {/* Location */}
                  <Text
                    style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 3 }}
                    numberOfLines={1}
                  >
                    {r.location}
                  </Text>

                  {/* Rating + from price */}
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Star size={11} color={colors.accent} fill={colors.accent} />
                      <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: colors.textPrimary }}>
                        {r.rating.toFixed(1)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontFamily: sans,
                        fontSize: 13,
                        fontWeight: "700",
                        color: r.fitsBudget ? colors.accent : colors.textSecondary,
                      }}
                    >
                      From ${r.cheapestMatch.toFixed(0)}
                    </Text>
                  </View>

                  {/* Matching dishes */}
                  {r.matchingItems.length > 0 && (
                    <Text
                      style={{
                        fontFamily: sans,
                        fontSize: 11,
                        color: colors.textSecondary,
                        marginTop: 6,
                        fontStyle: "italic",
                      }}
                      numberOfLines={1}
                    >
                      {r.matchingItems.slice(0, 2).join(" · ")}
                    </Text>
                  )}
                </View>
              </Pressable>
            </Animated.View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

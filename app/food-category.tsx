import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, Star, CheckCircle2, AlertCircle } from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import {
  getRestaurantsByFoodCategory,
  FOOD_CATEGORY_KEYWORDS,
  venueImageSource,
  type FoodCategoryResult,
} from "@/lib/restaurants";
import { useTheme } from "@/context/ThemeContext";
import { trackEvent } from "@/lib/analytics";
import { brandMedia } from "@/lib/brand-assets";
import { OffsetShadowCard, ScanlineOverlay } from "@/components/ui";
import { DEPTH } from "@/lib/design";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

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
      <View
        style={{
          paddingTop: 56,
          paddingBottom: 16,
          paddingHorizontal: 16,
          borderBottomWidth: 1,
          borderBottomColor: colors.textPrimary,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          style={{ marginBottom: 16 }}
          hitSlop={12}
        >
          <ArrowLeft size={20} color={colors.textPrimary} />
        </Pressable>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          {brandMedia.food[category ?? ""] ? (
            <OffsetShadowCard depth={DEPTH.sm} radius={8} fill={colors.surface} contentStyle={{ overflow: "hidden" }}>
              <Image
                source={brandMedia.food[category ?? ""]}
                style={{ width: 64, height: 64 }}
                contentFit="cover"
              />
            </OffsetShadowCard>
          ) : (
            <Text style={{ fontSize: 36 }}>{meta.emoji}</Text>
          )}
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 22,
                fontWeight: "900",
                color: colors.textPrimary,
                textTransform: "uppercase",
                letterSpacing: -0.5,
              }}
            >
              {meta.label}
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
                letterSpacing: 2,
                marginTop: 2,
              }}
            >
              BUDGET · ${budget} PER PERSON
            </Text>
          </View>
        </View>

        {/* Budget summary badges */}
        {!loading && results.length > 0 && (
          <View
            style={{
              flexDirection: "row",
              gap: 8,
              marginTop: 14,
              flexWrap: "wrap",
            }}
          >
            {fitCount > 0 && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  borderWidth: 1,
                  borderColor: "#22c55e",
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  backgroundColor: "#022c221a",
                }}
              >
                <CheckCircle2 size={11} color="#22c55e" />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: "#22c55e",
                    fontWeight: "700",
                  }}
                >
                  {fitCount} WITHIN BUDGET
                </Text>
              </View>
            )}
            {overCount > 0 && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  borderWidth: 1,
                  borderColor: colors.textSecondary,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <AlertCircle size={11} color={colors.textSecondary} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                  }}
                >
                  {overCount} OVER BUDGET
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* ── Body ── */}
      {loading ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}
        >
          <ActivityIndicator color={colors.textPrimary} size="large" />
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: colors.textSecondary,
              letterSpacing: 2,
            }}
          >
            SCANNING MENUS...
          </Text>
        </View>
      ) : error ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 12,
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
              borderWidth: 1,
              borderColor: colors.textPrimary,
              paddingHorizontal: 20,
              paddingVertical: 8,
            }}
          >
            <Text
              style={{ fontFamily: mono, fontSize: 11, color: colors.textPrimary }}
            >
              RETRY
            </Text>
          </Pressable>
        </View>
      ) : results.length === 0 ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}
        >
          <Text style={{ fontSize: 48, marginBottom: 16 }}>{meta.emoji}</Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 14,
              fontWeight: "700",
              color: colors.textPrimary,
              textTransform: "uppercase",
              textAlign: "center",
              marginBottom: 8,
            }}
          >
            No {meta.label} Found
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: colors.textSecondary,
              textAlign: "center",
              lineHeight: 18,
            }}
          >
            No restaurants currently have {meta.label.toLowerCase()} on their
            menus. Try a different category or increase your budget.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {results.map((r, i) => (
            <Animated.View
              key={r.restaurantId}
              entering={FadeInDown.delay(i * 60).springify()}
            >
              <Pressable
                onPress={() => {
                  trackEvent("food_category_restaurant_tapped", {
                    category,
                    restaurant: r.restaurantName,
                    fits_budget: r.fitsBudget,
                  }).catch(() => {});
                  router.push(`/restaurant/${r.slug}`);
                }}
                style={({ pressed }) => ({
                  borderWidth: 1.5,
                  borderColor: colors.textPrimary,
                  borderRadius: 8,
                  backgroundColor: colors.surface,
                  shadowColor: colors.hardShadow,
                  shadowOffset: { width: pressed ? 0 : DEPTH.sm, height: pressed ? 0 : DEPTH.sm },
                  shadowOpacity: pressed ? 0 : 1,
                  shadowRadius: 0,
                  elevation: pressed ? 0 : 4,
                  flexDirection: "row",
                  overflow: "hidden",
                })}
              >
                {/* Thumbnail */}
                <View style={{ width: 92, height: 92 }}>
                  <Image
                    source={venueImageSource(r.image)}
                    style={{ width: 92, height: 92 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={200}
                  />
                  <ScanlineOverlay opacity={0.05} />
                </View>

                {/* Info */}
                <View style={{ flex: 1, padding: 12 }}>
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
                        fontFamily: mono,
                        fontSize: 13,
                        fontWeight: "900",
                        color: colors.textPrimary,
                        textTransform: "uppercase",
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {r.restaurantName}
                    </Text>
                    {/* Budget fit badge */}
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: r.fitsBudget ? "#22c55e" : colors.textSecondary,
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        flexShrink: 0,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 9,
                          color: r.fitsBudget ? "#22c55e" : colors.textSecondary,
                          fontWeight: "700",
                        }}
                      >
                        {r.fitsBudget ? "✓ FITS" : "OVER"}
                      </Text>
                    </View>
                  </View>

                  {/* Location */}
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                      marginTop: 3,
                    }}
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
                    <View
                      style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                    >
                      <Star size={11} color={colors.textPrimary} fill={colors.textPrimary} />
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          fontWeight: "700",
                          color: colors.textPrimary,
                        }}
                      >
                        {r.rating.toFixed(1)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 12,
                        fontWeight: "900",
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
                        fontFamily: mono,
                        fontSize: 9,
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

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
import { ArrowLeft, Star, CheckCircle2 } from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import {
  getAllRestaurants,
  venueImageSource,
  type RestaurantListItem,
} from "@/lib/restaurants";
import { searchVenuesByIntent } from "@/lib/venue-search";
import { useTheme } from "@/context/ThemeContext";
import { trackEvent } from "@/lib/analytics";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

const MEAL_META: Record<string, { label: string; emoji: string }> = {
  breakfast: { label: "Breakfast spots", emoji: "🥞" },
  lunch: { label: "Lunch spots", emoji: "🥪" },
  dinner: { label: "Dinner spots", emoji: "🍽️" },
  snack: { label: "Snack & grab", emoji: "🥨" },
  drinks: { label: "Drinks & chill", emoji: "🍹" },
};

export default function MealFinderScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { budget: budgetParam, people: peopleParam, mealType } = useLocalSearchParams<{
    budget: string;
    people: string;
    mealType: string;
  }>();

  const budget = Number(budgetParam ?? "30");
  const people = Number(peopleParam ?? "2");
  const meta = MEAL_META[mealType ?? "lunch"] ?? MEAL_META.lunch;

  const [results, setResults] = useState<RestaurantListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAllRestaurants();

      // ── RAG-powered meal search ────────────────────────────────────────
      let ragFiltered: RestaurantListItem[] = [];
      try {
        const ragQuery = `${mealType ?? "lunch"} spots`;
        const searchResults = await searchVenuesByIntent(ragQuery, {
          limit: 30,
          threshold: 0.2,
          // Budget is a hard SQL filter — embedding "$X" in the query text does nothing.
          maxPrice: budget,
        });

        if (searchResults.length >= 3) {
          const ragIds = new Set(searchResults.map((r) => r.restaurantId));
          // Budget is a hard constraint — similarity search can't enforce it.
          ragFiltered = data.filter((r) => ragIds.has(r.id) && r.costPerPerson <= budget);
          // Preserve RAG ranking
          const rank = new Map(searchResults.map((r, i) => [r.restaurantId, i]));
          ragFiltered.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
        }
      } catch {
        // RAG failed — fall through to legacy
      }

      let finalResults: RestaurantListItem[];
      if (ragFiltered.length >= 3) {
        finalResults = ragFiltered.slice(0, 30);
      } else {
        // Legacy fallback: filter by cost and crude vibe matching
        const validVenues = data.filter((r) => r.costPerPerson <= budget);

        let filtered = validVenues;
        if (mealType === "breakfast") {
          filtered = validVenues.filter(r => r.vibes.includes("cozy") || r.name.toLowerCase().includes("cafe") || r.vibes.includes("casual"));
        } else if (mealType === "drinks") {
          filtered = validVenues.filter(r => r.vibes.includes("lively") || r.name.toLowerCase().includes("bar"));
        }

        if (filtered.length === 0) {
          filtered = validVenues;
        }

        filtered.sort((a, b) => b.rating - a.rating);
        finalResults = filtered.slice(0, 30);
      }
      setResults(finalResults);

      trackEvent("meal_finder_viewed", {
        budget,
        people,
        mealType,
        result_count: finalResults.length,
        source: ragFiltered.length >= 3 ? "rag" : "legacy",
      }).catch(() => {});
    } catch (e: any) {
      setError(e?.message ?? "Failed to load results.");
    } finally {
      setLoading(false);
    }
  }, [budget, mealType, people]);

  useEffect(() => {
    load();
  }, [load]);

  const fitCount = results.length;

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

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={{ fontSize: 36 }}>{meta.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: serif, fontSize: 24, fontWeight: "600", color: colors.textPrimary }}>
              {meta.label}
            </Text>
            <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
              Under ${budget} per person · {people} {people === 1 ? "person" : "people"}
            </Text>
          </View>
        </View>

        {/* Budget summary badge */}
        {!loading && results.length > 0 && (
          <View style={{ flexDirection: "row", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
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
          </View>
        )}
      </View>

      {/* ── Body ── */}
      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>
            Finding tables…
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
          <Text style={{ fontSize: 48, marginBottom: 16 }}>💸</Text>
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
            Too pricey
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
            We couldn't find any spots for {mealType} under ${budget} per person. Try increasing your budget.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {results.map((r, i) => (
            <Animated.View
              key={r.id}
              entering={FadeInDown.delay(i * 60).springify()}
            >
              <Pressable
                onPress={() => {
                  tapHaptic().catch(() => {});
                  trackEvent("meal_finder_restaurant_tapped", {
                    mealType,
                    restaurant: r.name,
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
                  {/* Name */}
                  <Text
                    style={{
                      fontFamily: serif,
                      fontSize: 16,
                      fontWeight: "600",
                      color: colors.textPrimary,
                    }}
                    numberOfLines={1}
                  >
                    {r.name}
                  </Text>

                  {/* Location */}
                  <Text
                    style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 3 }}
                    numberOfLines={1}
                  >
                    {r.location}
                  </Text>

                  {/* Rating + Est cost */}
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
                    <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: colors.accent }}>
                      ~${r.costPerPerson} pp
                    </Text>
                  </View>

                  {/* Vibes */}
                  {r.vibes && r.vibes.length > 0 && (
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
                      {r.vibes.slice(0, 3).join(" · ")}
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

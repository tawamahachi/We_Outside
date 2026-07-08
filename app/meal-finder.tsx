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
  getAllRestaurants,
  venueImageSource,
  type RestaurantListItem,
} from "@/lib/restaurants";
import { searchVenuesByIntent } from "@/lib/venue-search";
import { useTheme } from "@/context/ThemeContext";
import { trackEvent } from "@/lib/analytics";
import { ScanlineOverlay } from "@/components/ui";
import { DEPTH } from "@/lib/design";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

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

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={{ fontSize: 36 }}>{meta.emoji}</Text>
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
              UNDER ${budget} PER PERSON · {people} {people === 1 ? "PERSON" : "PEOPLE"}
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
            FINDING TABLES...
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
          <Text style={{ fontSize: 48, marginBottom: 16 }}>💸</Text>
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
            Too pricey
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
            We couldn't find any spots for {mealType} under ${budget} per person. Try increasing your budget.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {results.map((r, i) => (
            <Animated.View
              key={r.id}
              entering={FadeInDown.delay(i * 60).springify()}
            >
              <Pressable
                onPress={() => {
                  trackEvent("meal_finder_restaurant_tapped", {
                    mealType,
                    restaurant: r.name,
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
                  {/* Name */}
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
                      {r.name}
                    </Text>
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

                  {/* Rating + Est cost */}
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
                        color: colors.accent,
                      }}
                    >
                      ~${r.costPerPerson} pp
                    </Text>
                  </View>

                  {/* Vibes */}
                  {r.vibes && r.vibes.length > 0 && (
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

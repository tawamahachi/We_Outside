import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, ShieldBan } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { getAllRestaurants, type RestaurantListItem } from "@/lib/restaurants";
import {
  getExcludedRestaurantSlugs,
  setRestaurantExcluded,
} from "@/lib/user-settings";

const mono = {
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
} as const;

export default function RestaurantExclusionsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [restaurants, setRestaurants] = useState<RestaurantListItem[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    Promise.all([
      getAllRestaurants({ includeExcluded: true }),
      getExcludedRestaurantSlugs(),
    ])
      .then(([rows, excludedSlugs]) => {
        if (!mounted) return;
        setRestaurants(rows);
        setExcluded(new Set(excludedSlugs));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const sortedRestaurants = useMemo(
    () => [...restaurants].sort((a, b) => a.name.localeCompare(b.name)),
    [restaurants],
  );

  async function toggleExcluded(slug: string) {
    const nextExcluded = !excluded.has(slug);
    setExcluded((prev) => {
      const next = new Set(prev);
      if (nextExcluded) next.add(slug);
      else next.delete(slug);
      return next;
    });

    try {
      await setRestaurantExcluded(slug, nextExcluded);
    } catch {
      setExcluded((prev) => {
        const next = new Set(prev);
        if (nextExcluded) next.delete(slug);
        else next.add(slug);
        return next;
      });
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          marginTop: 36,
          marginBottom: 20,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          style={{
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: colors.textPrimary,
          }}
        >
          <ArrowLeft size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 10,
              color: colors.accent,
              letterSpacing: 2,
            }}
          >
            // curator guardrails
          </Text>
          <Text
            style={{
              fontFamily: mono.default,
              fontSize: 22,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            Restaurant Exclusions
          </Text>
        </View>
      </View>

      <View
        style={{
          borderWidth: 1.5,
          borderColor: colors.textPrimary,
          borderRadius: 8,
          backgroundColor: colors.surface,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <Text
          style={{
            fontFamily: mono.default,
            fontSize: 11,
            color: colors.textSecondary,
            lineHeight: 18,
          }}
        >
          Excluded restaurants will be hidden from AI planning, discovery, and
          map recommendations until you re-enable them.
        </Text>
      </View>

      {loading ? (
        <View style={{ paddingVertical: 48, alignItems: "center" }}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {sortedRestaurants.map((restaurant) => {
            const isExcluded = excluded.has(restaurant.slug);
            return (
              <Pressable
                key={restaurant.id}
                onPress={() => toggleExcluded(restaurant.slug)}
                style={{
                  borderWidth: 1.5,
                  borderColor: colors.textPrimary,
                  borderRadius: 6,
                  backgroundColor: colors.surface,
                  padding: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: mono.default,
                      fontSize: 13,
                      fontWeight: "700",
                      color: colors.textPrimary,
                      textTransform: "uppercase",
                    }}
                  >
                    {restaurant.name}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono.default,
                      fontSize: 10,
                      color: colors.textSecondary,
                      marginTop: 4,
                    }}
                  >
                    {restaurant.location} · {restaurant.priceLevel} ·{" "}
                    {restaurant.vibes.slice(0, 2).join(", ")}
                  </Text>
                </View>
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: isExcluded
                      ? "#e05a5a"
                      : colors.textPrimary,
                    backgroundColor: isExcluded
                      ? "#e05a5a"
                      : "transparent",
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <ShieldBan
                    size={12}
                    color={isExcluded ? colors.background : colors.textPrimary}
                  />
                  <Text
                    style={{
                      fontFamily: mono.default,
                      fontSize: 9,
                      fontWeight: "900",
                      color: isExcluded
                        ? colors.background
                        : colors.textPrimary,
                      letterSpacing: 1.5,
                    }}
                  >
                    {isExcluded ? "EXCLUDED" : "ACTIVE"}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

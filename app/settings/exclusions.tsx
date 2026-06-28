import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, ShieldBan, ShieldCheck } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { getAllRestaurants, type RestaurantListItem } from "@/lib/restaurants";
import {
  getExcludedRestaurantSlugs,
  setRestaurantExcluded,
} from "@/lib/user-settings";
import { sans, mono, serif, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { SoftCard } from "@/components/ui";
import { tapHaptic } from "@/lib/haptics";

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
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const sortedRestaurants = useMemo(
    () => [...restaurants].sort((a, b) => a.name.localeCompare(b.name)),
    [restaurants],
  );

  async function toggleExcluded(slug: string) {
    tapHaptic().catch(() => {});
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

  const excludedCount = excluded.size;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          marginTop: 44,
          marginBottom: 24,
        }}
      >
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
          style={{
            width: 40,
            height: 40,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            ...SOFT_SHADOW_SM,
          }}
        >
          <ArrowLeft size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.accent,
              letterSpacing: 2,
              textTransform: "uppercase",
              marginBottom: 4,
            }}
          >
            // curator guardrails
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 22,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 1,
            }}
          >
            Exclusions
          </Text>
        </View>
      </View>

      {/* Info card */}
      <SoftCard contentStyle={{ padding: 16, marginBottom: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: RADIUS.soft,
              backgroundColor: `${colors.accent}15`,
              alignItems: "center",
              justifyContent: "center",
              marginTop: 1,
            }}
          >
            <ShieldBan size={16} color={colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "600", color: colors.textPrimary, marginBottom: 4 }}>
              AI skips excluded spots
            </Text>
            <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, lineHeight: 19 }}>
              Excluded restaurants are hidden from planning, discovery, and map recommendations until you re-enable them.
            </Text>
            {excludedCount > 0 && (
              <View
                style={{
                  marginTop: 10,
                  alignSelf: "flex-start",
                  borderRadius: RADIUS.pill,
                  backgroundColor: `${colors.accent}18`,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: "700", color: colors.accent, letterSpacing: 1 }}>
                  {excludedCount} EXCLUDED
                </Text>
              </View>
            )}
          </View>
        </View>
      </SoftCard>

      {/* Restaurant list */}
      {loading ? (
        <View style={{ paddingVertical: 56, alignItems: "center" }}>
          <ActivityIndicator color={colors.accent} />
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 12 }}>
            Loading venues…
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {sortedRestaurants.map((restaurant) => {
            const isExcluded = excluded.has(restaurant.slug);
            return (
              <SoftCard
                key={restaurant.id}
                onPress={() => toggleExcluded(restaurant.slug)}
                contentStyle={{ padding: 14 }}
                haptic={false}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: RADIUS.soft,
                      backgroundColor: isExcluded ? "#D0534F18" : `${colors.accent}12`,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {isExcluded ? (
                      <ShieldBan size={16} color="#D0534F" />
                    ) : (
                      <ShieldCheck size={16} color={colors.accent} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: sans,
                        fontSize: 14,
                        fontWeight: "600",
                        color: isExcluded ? colors.textSecondary : colors.textPrimary,
                        textDecorationLine: isExcluded ? "line-through" : "none",
                      }}
                    >
                      {restaurant.name}
                    </Text>
                    <Text
                      style={{
                        fontFamily: sans,
                        fontSize: 12,
                        color: colors.textSecondary,
                        marginTop: 3,
                      }}
                    >
                      {restaurant.location} · {restaurant.priceLevel} · {restaurant.vibes.slice(0, 2).join(", ")}
                    </Text>
                  </View>
                  <View
                    style={{
                      borderRadius: RADIUS.pill,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      backgroundColor: isExcluded ? "#D0534F18" : `${colors.accent}15`,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        fontWeight: "900",
                        color: isExcluded ? "#D0534F" : colors.accent,
                        letterSpacing: 1,
                        textTransform: "uppercase",
                      }}
                    >
                      {isExcluded ? "OFF" : "ON"}
                    </Text>
                  </View>
                </View>
              </SoftCard>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

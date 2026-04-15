import { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  Modal,
  ActivityIndicator,
  Switch,
  RefreshControl,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import {
  Clock3,
  Compass,
  Flame,
  Star,
  Heart,
  Tent,
  Wine,
  Coffee,
  Music,
  Utensils,
  Users,
  MapPin,
  User,
  MessageCircleMore,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withTiming,
  withSequence,
  FadeInDown,
} from "react-native-reanimated";
import { getAllRestaurants, type RestaurantListItem } from "@/lib/restaurants";
import { generateRestaurantCombos, type MealOption } from "@/lib/ai-planner";
import { WebSafeSlider } from "@/components/WebSafeSlider";
import { BrandedRefreshBanner } from "@/components/BrandedRefreshBanner";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { trackEvent } from "@/lib/analytics";
import { getWeeklySeed, seededRandom } from "@/lib/utils";
import { useTheme } from "@/context/ThemeContext";
import { blurActiveElementWeb } from "@/lib/web-a11y";
import { USER_PREFS_KEY, type UserPrefs } from "@/app/onboarding";
import {
  buildSurprisePlanParams,
  getTimeLabel,
  inferCurrentArea,
  loadStoredPrefs,
} from "@/lib/concierge";
import { successHaptic, tapHaptic } from "@/lib/haptics";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

const VIBE_CHIPS = [
  "COZY",
  "LIVELY",
  "ROMANTIC",
  "CHAOTIC",
  "OUTDOOR",
  "FAMILY",
  "UPSCALE",
  "QUICK GRAB",
  "FINE DINING",
  "HIDDEN GEM",
];

const CUISINE_CHIPS = [
  "CHINESE",
  "THAI",
  "INDIAN",
  "MEXICAN",
  "PORTUGUESE",
  "JAPANESE",
  "GREEK",
  "TURKISH",
];

const AnimatedPressableBase = Animated.createAnimatedComponent(Pressable);

function AnimatedPressable(props: any) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressableBase
      {...props}
      onPress={async (event: any) => {
        tapHaptic().catch(() => {});
        await props.onPress?.(event);
      }}
      onPressIn={() => {
        scale.value = withSpring(0.98);
      }}
      onPressOut={() => {
        scale.value = withSpring(1);
      }}
      style={[props.style, animatedStyle]}
    >
      {props.children}
    </AnimatedPressableBase>
  );
}

export default function HomeScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const [budgetAmount, setBudgetAmount] = useState(50);
  const [selectedVibes, setSelectedVibes] = useState<string[]>(["COZY"]);
  const [peopleCount, setPeopleCount] = useState(2);
  const [isMultiLocation, setIsMultiLocation] = useState(false);
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [homeLoading, setHomeLoading] = useState(true);
  const [surprising, setSurprising] = useState(false);
  const [locationHint, setLocationHint] = useState("");

  const [suggestions, setSuggestions] = useState<RestaurantListItem[]>([]);
  const [pregeneratedCombos, setPregeneratedCombos] = useState<
    Record<string, MealOption[]>
  >({});

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<RestaurantListItem | null>(null);
  const [loadingCombos, setLoadingCombos] = useState(false);
  const [combos, setCombos] = useState<MealOption[]>([]);

  // Animations
  const headerOpacity = useSharedValue(0);
  const pulseScale = useSharedValue(1);
  const timeLabel = getTimeLabel();

  async function loadHomeData(refresh = false) {
    if (refresh) {
      setRefreshing(true);
    } else {
      setHomeLoading(true);
    }

    try {
      const [prefs, area, data] = await Promise.all([
        loadStoredPrefs(),
        inferCurrentArea().catch(() => ""),
        getAllRestaurants(),
      ]);

      setBudgetAmount(prefs.budget ?? 50);
      setPeopleCount(prefs.people ?? 2);
      setSelectedVibes(prefs.vibes?.length ? prefs.vibes : ["COZY"]);
      setLocationHint(area);

      const lowerVibes = (prefs.vibes ?? []).map((v) => v.toLowerCase());
      const vibeMatches =
        lowerVibes.length > 0
          ? data.filter((r) =>
              r.vibes.some((v) => lowerVibes.includes(v.toLowerCase())),
            )
          : [];

      setSuggestions(
        vibeMatches.length >= 3 ? vibeMatches.slice(0, 5) : data.slice(0, 5),
      );

      trackEvent(refresh ? "home_refreshed" : "home_loaded", {
        suggestion_count: (vibeMatches.length >= 3
          ? vibeMatches.slice(0, 5)
          : data.slice(0, 5)
        ).length,
        location_hint: area || null,
        budget: prefs.budget ?? 50,
        people: prefs.people ?? 2,
      }).catch(() => {});
    } finally {
      setHomeLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 1000 });
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.02, { duration: 1000 }),
        withTiming(1, { duration: 1000 }),
      ),
      -1,
      true,
    );

    loadHomeData(false);
  }, []);

  useEffect(() => {
    if (suggestions.length === 0) return;

    let isActive = true;
    const fetchCombos = async () => {
      const weekSeed = getWeeklySeed();
      // Use the user's actual onboarding budget and party size
      const pregenBudget = budgetAmount;
      const pregenPeople = peopleCount;

      for (const r of suggestions) {
        if (!isActive) break;

        const cacheKey = `combos_${weekSeed}_${r.id}_${pregenBudget}_${pregenPeople}`;

        try {
          const cached = await AsyncStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (isActive) {
              setPregeneratedCombos((prev) => ({ ...prev, [r.id]: parsed }));
            }
            continue;
          }

          const generated = await generateRestaurantCombos(
            r.name,
            pregenBudget,
            pregenPeople,
          );
          if (isActive) {
            setPregeneratedCombos((prev) => ({ ...prev, [r.id]: generated }));
            AsyncStorage.setItem(cacheKey, JSON.stringify(generated)).catch(
              (e) => console.error("Cache save error:", e),
            );
          }
        } catch (error) {
          console.error(`Failed to pregenerate combos for ${r.name}:`, error);
        }
      }
    };

    // Reset combos when parameters change
    setPregeneratedCombos({});
    fetchCombos();

    return () => {
      isActive = false;
    };
  }, [suggestions, budgetAmount, peopleCount]);

  const handleRestaurantPress = async (restaurant: RestaurantListItem) => {
    blurActiveElementWeb();
    trackEvent("home_suggestion_opened", {
      restaurant_id: restaurant.id,
      slug: restaurant.slug,
      name: restaurant.name,
    }).catch(() => {});
    setSelectedRestaurant(restaurant);
    setModalVisible(true);

    if (pregeneratedCombos[restaurant.id]) {
      setCombos(pregeneratedCombos[restaurant.id]);
      setLoadingCombos(false);
      return;
    }

    setLoadingCombos(true);
    setCombos([]);

    try {
      const weekSeed = getWeeklySeed();
      const pregenBudget = 25;
      const pregenPeople = 1;
      const cacheKey = `combos_${weekSeed}_${restaurant.id}_${pregenBudget}_${pregenPeople}`;

      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        setCombos(parsed);
        setPregeneratedCombos((prev) => ({ ...prev, [restaurant.id]: parsed }));
        setLoadingCombos(false);
        return;
      }

      const generatedCombos = await generateRestaurantCombos(
        restaurant.name,
        pregenBudget,
        pregenPeople,
      );
      setCombos(generatedCombos);
      setPregeneratedCombos((prev) => ({
        ...prev,
        [restaurant.id]: generatedCombos,
      }));
      AsyncStorage.setItem(cacheKey, JSON.stringify(generatedCombos)).catch(
        (e) => console.error("Cache save error:", e),
      );
    } catch (error) {
      console.error("Failed to generate combos:", error);
    } finally {
      setLoadingCombos(false);
    }
  };

  const vibeParam = selectedVibes.join(",").toLowerCase();
  const cuisineParam = selectedCuisines.join(",").toLowerCase();
  const stopsParam = isMultiLocation ? 3 : 4;
  const planUrl = `/plan?budget=${budgetAmount}&vibe=${vibeParam}&people=${peopleCount}&stops=${stopsParam}&cuisine=${cuisineParam}`;

  const handleSurpriseMe = async () => {
    trackEvent("surprise_me_started", {
      budget: budgetAmount,
      people: peopleCount,
      location_hint: locationHint || null,
      vibe_count: selectedVibes.length,
    }).catch(() => {});
    setSurprising(true);

    try {
      const params = await buildSurprisePlanParams();
      trackEvent("surprise_me_ready", {
        budget: params.budget,
        people: params.people,
        stops: params.stops,
        vibe: params.vibe,
        location: params.location || null,
        transport: params.transport,
      }).catch(() => {});
      successHaptic().catch(() => {});
      router.push({ pathname: "/plan", params });
    } catch (error: any) {
      trackEvent("surprise_me_failed", {
        message: error?.message ?? "unknown",
      }).catch(() => {});
    } finally {
      setSurprising(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadHomeData(true)}
          tintColor={colors.textPrimary}
          colors={[colors.textPrimary]}
          progressBackgroundColor={colors.background}
        />
      }
    >
      <BrandedRefreshBanner active={refreshing} />
      {/* ── Header ── */}
      <Animated.View
        style={[
          { paddingTop: 60, paddingBottom: 8, alignItems: "center" },
          { opacity: headerOpacity },
        ]}
      >
        <Text
          style={{
            fontFamily: mono,
            fontSize: 42,
            fontWeight: "900",
            color: colors.textPrimary,
            letterSpacing: -2,
            textTransform: "uppercase",
          }}
        >
          WE OUTSIDE
        </Text>
        <Text
          style={{
            fontFamily: mono,
            fontSize: 10,
            color: colors.textSecondary,
            letterSpacing: 4,
            marginTop: 4,
          }}
        >
          DISCOVERY ENGINE // VER 2.0.0
        </Text>
      </Animated.View>

      {/* ── [01] Budget ── */}
      <Animated.View
        entering={FadeInDown.delay(80).springify()}
        style={{ paddingHorizontal: 16, marginTop: 18 }}
      >
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.textPrimary,
            backgroundColor: colors.surface,
            padding: 16,
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              letterSpacing: 3,
              textTransform: "uppercase",
            }}
          >
            Smart start
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 18,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              marginTop: 8,
            }}
          >
            Use context instead of setup
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              lineHeight: 18,
              color: colors.textSecondary,
              marginTop: 8,
            }}
          >
            Pull from your saved preferences, location, and the current time
            when you do not want to tune every field.
          </Text>

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              marginTop: 14,
            }}
          >
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Clock3 size={12} color={colors.textPrimary} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textPrimary,
                }}
              >
                {timeLabel.toUpperCase()}
              </Text>
            </View>
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Users size={12} color={colors.textPrimary} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textPrimary,
                }}
              >
                {peopleCount === 1 ? "SOLO" : `${peopleCount} PEOPLE`}
              </Text>
            </View>
            {locationHint ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <MapPin size={12} color={colors.textPrimary} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textPrimary,
                  }}
                >
                  {locationHint.toUpperCase()}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
            <Pressable
              onPress={handleSurpriseMe}
              disabled={surprising}
              style={{
                flex: 1.15,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: colors.textPrimary,
                padding: 14,
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Compass size={16} color={colors.background} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    fontWeight: "900",
                    color: colors.background,
                    letterSpacing: 2,
                    textTransform: "uppercase",
                  }}
                >
                  {surprising ? "Building..." : "Surprise Me"}
                </Text>
              </View>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  lineHeight: 16,
                  color: colors.background,
                  marginTop: 8,
                }}
              >
                One tap based on your defaults, GPS area, and time of day.
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                tapHaptic().catch(() => {});
                trackEvent("concierge_entry_opened", {
                  from: "home",
                }).catch(() => {});
                router.push("/concierge");
              }}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                padding: 14,
              }}
            >
              <MessageCircleMore size={16} color={colors.textPrimary} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  letterSpacing: 2,
                  textTransform: "uppercase",
                  marginTop: 10,
                }}
              >
                AI Concierge
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  lineHeight: 16,
                  color: colors.textSecondary,
                  marginTop: 8,
                }}
              >
                Type a request like a person and drill into 2-3 AI-built routes.
              </Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>

      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text
          style={{
            fontFamily: mono,
            fontSize: 24,
            color: colors.textPrimary,
            textTransform: "uppercase",
            marginBottom: 12,
          }}
        >
          [01] Set the Budget
        </Text>
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.textPrimary,
            padding: 20,
            backgroundColor: colors.background,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 28,
                fontWeight: "900",
                color: colors.textPrimary,
              }}
            >
              ${budgetAmount}
            </Text>
          </View>
          <WebSafeSlider
            minimumValue={10}
            maximumValue={300}
            step={5}
            value={budgetAmount}
            onValueChange={setBudgetAmount}
            minimumTrackTintColor={colors.textSecondary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.textPrimary}
            style={{ width: "100%", height: 30 }}
          />
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginTop: 8,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
              }}
            >
              $ (BROKE)
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
              }}
            >
              $$$ (BALLIN')
            </Text>
          </View>
        </View>
      </View>

      {/* ── [02] Party Size ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 24,
              color: colors.textPrimary,
              textTransform: "uppercase",
            }}
          >
            [02] Party Size
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textPrimary,
                textTransform: "uppercase",
              }}
            >
              Multi-Stop
            </Text>
            <Switch
              value={isMultiLocation}
              onValueChange={setIsMultiLocation}
              trackColor={{ false: colors.border, true: colors.textPrimary }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.border}
            />
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[1, 2, 3, 4, 5].map((n) => {
            const active = peopleCount === n;
            return (
              <AnimatedPressable
                key={n}
                onPress={() => setPeopleCount(n)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  backgroundColor: active ? colors.primary : colors.background,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 18,
                    fontWeight: "700",
                    color: active ? colors.background : colors.textPrimary,
                  }}
                >
                  {n === 5 ? "5+" : String(n)}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      {/* ── [03] Choose the Vibe ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text
          style={{
            fontFamily: mono,
            fontSize: 24,
            color: colors.textPrimary,
            textTransform: "uppercase",
            marginBottom: 12,
          }}
        >
          [03] Choose the Vibe
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {VIBE_CHIPS.map((vibe) => {
            const active = selectedVibes.includes(vibe);
            return (
              <AnimatedPressable
                key={vibe}
                onPress={() =>
                  setSelectedVibes((prev) =>
                    prev.includes(vibe)
                      ? prev.filter((v) => v !== vibe)
                      : [...prev, vibe],
                  )
                }
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  backgroundColor: active ? colors.primary : colors.background,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? colors.background : colors.textPrimary,
                  }}
                >
                  {vibe}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      {/* ── [04] Cuisines & Countries ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 32 }}>
        <Text
          style={{
            fontFamily: mono,
            fontSize: 24,
            color: colors.textPrimary,
            textTransform: "uppercase",
            marginBottom: 12,
          }}
        >
          [04] Cuisines & Countries
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {CUISINE_CHIPS.map((cuisine) => {
            const active = selectedCuisines.includes(cuisine);
            return (
              <AnimatedPressable
                key={cuisine}
                onPress={() =>
                  setSelectedCuisines((prev) =>
                    prev.includes(cuisine)
                      ? prev.filter((c) => c !== cuisine)
                      : [...prev, cuisine],
                  )
                }
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  backgroundColor: active ? colors.primary : colors.background,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? colors.background : colors.textPrimary,
                  }}
                >
                  {cuisine}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      </View>

      {/* ── Suggestions (randomized cards) ── */}
      {homeLoading ? (
        <View style={{ marginTop: 40, paddingHorizontal: 16, gap: 12 }}>
          <ShimmerSkeleton height={160} radius={16} />
          <ShimmerSkeleton height={160} radius={16} />
        </View>
      ) : suggestions.length > 0 ? (
        <View style={{ marginTop: 40, paddingHorizontal: 16 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 24,
              color: colors.textPrimary,
              textTransform: "uppercase",
              marginBottom: 12,
            }}
          >
            [05] Suggestions
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12 }}
          >
            {suggestions.map((r, i) => (
              <AnimatedPressable
                key={r.id}
                entering={FadeInDown.delay(i * 100).springify()}
                onPress={() => handleRestaurantPress(r)}
              >
                <View
                  style={{
                    width: 180,
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    backgroundColor: colors.background,
                  }}
                >
                  <Image
                    source={{ uri: r.image }}
                    style={{ width: "100%", height: 110 }}
                    contentFit="cover"
                    placeholder={`https://picsum.photos/seed/${r.slug}/400/300`}
                    cachePolicy="memory-disk"
                    transition={200}
                    onError={(err) => {
                      console.warn(`Failed to render image for ${r.slug}`);
                    }}
                  />
                  <View
                    style={{
                      padding: 10,
                      borderTopWidth: 1,
                      borderTopColor: colors.textPrimary,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 12,
                        fontWeight: "700",
                        color: colors.textPrimary,
                        textTransform: "uppercase",
                      }}
                      numberOfLines={1}
                    >
                      {r.name}
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: colors.textSecondary,
                        marginTop: 2,
                      }}
                      numberOfLines={1}
                    >
                      {r.location}
                    </Text>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        marginTop: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 16,
                          fontWeight: "900",
                          color: colors.textPrimary,
                        }}
                      >
                        {r.rating.toFixed(1)}
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textSecondary,
                        }}
                      >
                        {r.priceLevel}
                      </Text>
                    </View>
                  </View>
                </View>
              </AnimatedPressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* ── Generate Master Plan ── */}
      <View style={{ paddingHorizontal: 16, marginTop: 40 }}>
        <AnimatedPressable
          onPress={() => {
            blurActiveElementWeb();
            trackEvent("manual_plan_started", {
              budget: budgetAmount,
              people: peopleCount,
              stops: stopsParam,
              vibe_count: selectedVibes.length,
              cuisine_count: selectedCuisines.length,
              multi_stop: isMultiLocation,
            }).catch(() => {});
            router.push(planUrl as any);
          }}
          style={{
            borderWidth: 2,
            borderColor: colors.textPrimary,
            paddingVertical: 18,
            backgroundColor: colors.textPrimary,
            alignItems: "center",
            transform: [{ scale: pulseScale }],
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 22,
              fontWeight: "900",
              color: colors.background,
              textTransform: "uppercase",
              letterSpacing: 4,
            }}
          >
            GENERATE MASTER PLAN _
          </Text>
        </AnimatedPressable>
      </View>

      {/* ── Footer ── */}
      <View
        style={{ alignItems: "center", marginTop: 48, paddingHorizontal: 16 }}
      >
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 12,
            paddingVertical: 4,
            marginBottom: 8,
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 9,
              color: colors.textSecondary,
            }}
          >
            ID: 0x4F2A // STATUS: STANDBY
          </Text>
        </View>
        <Text
          style={{
            fontFamily: mono,
            fontSize: 8,
            color: colors.border,
            letterSpacing: 2,
            textTransform: "uppercase",
          }}
        >
          Proprietary Interface // (C) 2026 WE OUTSIDE INC.
        </Text>
      </View>

      {/* ── Combo Popup Modal ── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => {
          blurActiveElementWeb();
          setModalVisible(false);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.overlay,
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: colors.background,
              borderTopWidth: 2,
              borderLeftWidth: 2,
              borderRightWidth: 2,
              borderColor: colors.textPrimary,
              padding: 24,
              height: "85%",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <View>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    textTransform: "uppercase",
                    marginBottom: 4,
                  }}
                >
                  AI SUGGESTIONS // $25 (1 PERSON)
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 24,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    textTransform: "uppercase",
                  }}
                >
                  {selectedRestaurant?.name}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  blurActiveElementWeb();
                  setModalVisible(false);
                }}
                style={{ padding: 8 }}
              >
                <X color={colors.textPrimary} size={24} />
              </Pressable>
            </View>

            {loadingCombos ? (
              <View
                style={{
                  flex: 1,
                  gap: 16,
                  paddingTop: 24,
                }}
              >
                <ShimmerSkeleton height={72} radius={16} />
                <ShimmerSkeleton height={136} radius={18} />
                <ShimmerSkeleton height={136} radius={18} />
              </View>
            ) : combos.length > 0 ? (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 24, paddingBottom: 40 }}
              >
                {combos.map((combo, idx) => (
                  <View
                    key={idx}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: 16,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        marginBottom: 12,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 16,
                          fontWeight: "700",
                          color: colors.textPrimary,
                          textTransform: "uppercase",
                          flex: 1,
                        }}
                      >
                        {combo.combo_name}
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 16,
                          fontWeight: "900",
                          color: colors.textPrimary,
                        }}
                      >
                        ${combo.combo_total.toFixed(2)}
                      </Text>
                    </View>

                    <View style={{ gap: 8 }}>
                      {combo.items.map((item, itemIdx) => (
                        <View
                          key={itemIdx}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              flex: 1,
                              gap: 4,
                              paddingRight: 8,
                            }}
                          >
                            {item.is_extra ? (
                              <Text
                                style={{
                                  fontFamily: mono,
                                  fontSize: 8,
                                  color: "#f87171",
                                  borderWidth: 1,
                                  borderColor: "#451a1a",
                                  backgroundColor: "#2a0808",
                                  paddingHorizontal: 4,
                                  paddingVertical: 1,
                                }}
                              >
                                OVER BUDGET
                              </Text>
                            ) : (
                              <Text
                                style={{
                                  fontFamily: mono,
                                  fontSize: 12,
                                  color: colors.textPrimary,
                                }}
                              >
                                -
                              </Text>
                            )}
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 12,
                                color: item.is_extra
                                  ? "#f87171"
                                  : colors.textPrimary,
                                flex: 1,
                              }}
                            >
                              {item.dish}
                            </Text>
                          </View>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 12,
                              color: item.is_extra
                                ? "#f87171"
                                : colors.textPrimary,
                            }}
                          >
                            {item.is_extra ? "+" : ""}${item.price.toFixed(2)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}

                <Pressable
                  onPress={() => {
                    blurActiveElementWeb();
                    setModalVisible(false);
                    if (selectedRestaurant)
                      router.push(`/restaurant/${selectedRestaurant.slug}`);
                  }}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    paddingVertical: 16,
                    alignItems: "center",
                    marginTop: 8,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 14,
                      fontWeight: "700",
                      color: colors.textPrimary,
                      textTransform: "uppercase",
                    }}
                  >
                    VIEW FULL MENU -]
                  </Text>
                </Pressable>
              </ScrollView>
            ) : (
              <View
                style={{
                  flex: 1,
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 12,
                    color: colors.textSecondary,
                    textTransform: "uppercase",
                  }}
                >
                  NO COMBOS FOUND FOR THIS BUDGET.
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

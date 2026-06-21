import { useState, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  Modal,
  ScrollView,
  RefreshControl,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import {
  Clock3,
  Compass,
  Users,
  MapPin,
  MessageCircleMore,
  X,
} from "lucide-react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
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
import {
  ParallaxHero,
  OffsetShadowCard,
  PressableScale,
  TiltCard,
  SectionLabel,
  ExtrudedText,
  Marquee,
  ScanlineOverlay,
} from "@/components/ui";
import { brandMedia } from "@/lib/brand-assets";
import { mono, TRACK, DEPTH } from "@/lib/design";
import { trackEvent } from "@/lib/analytics";
import { getWeeklySeed } from "@/lib/utils";
import { useTheme } from "@/context/ThemeContext";
import { blurActiveElementWeb } from "@/lib/web-a11y";
import {
  buildSurprisePlanParams,
  getTimeLabel,
  inferCurrentArea,
  loadStoredPrefs,
} from "@/lib/concierge";
import { successHaptic } from "@/lib/haptics";
import { HOME_VIBE_LABELS } from "@/lib/vibes";

// Surfaced quick-filter chips, derived from the canonical vibe taxonomy
// (lib/vibes.ts) so the home filter and the admin tagging vocabulary can never
// drift apart.
const VIBE_CHIPS = HOME_VIBE_LABELS;

const CUISINE_CHIPS = [
  "CHINESE", "THAI", "INDIAN", "MEXICAN", "PORTUGUESE",
  "JAPANESE", "GREEK", "TURKISH",
];

const ACTIVITY_CHIPS = ["MOVIES", "PARK", "PAINTING", "ROLLER SKATING", "BOWLING"];

const FOOD_CHIPS: { key: string; label: string; emoji: string }[] = [
  { key: "pizza",       label: "Pizza",       emoji: "🍕" },
  { key: "burgers",     label: "Burgers",     emoji: "🍔" },
  { key: "steak",       label: "Steak",       emoji: "🥩" },
  { key: "chicken",     label: "Chicken",     emoji: "🍗" },
  { key: "sushi",       label: "Sushi",       emoji: "🍣" },
  { key: "pasta",       label: "Pasta",       emoji: "🍝" },
  { key: "wraps",       label: "Wraps",       emoji: "🌮" },
  { key: "salads",      label: "Salads",      emoji: "🥗" },
  { key: "noodles",     label: "Noodles",     emoji: "🍜" },
  { key: "desserts",    label: "Desserts",    emoji: "🍰" },
  { key: "coffee",      label: "Coffee",      emoji: "☕" },
  { key: "traditional", label: "Traditional", emoji: "🥘" },
];

const HERO_HEIGHT = 380;

export default function HomeScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const [homeMode, setHomeMode] = useState<"meal" | "plan">("meal");
  const [selectedMealType, setSelectedMealType] = useState("lunch");
  const [budgetAmount, setBudgetAmount] = useState(50);
  const [selectedVibes, setSelectedVibes] = useState<string[]>(["COZY"]);
  const [peopleCount, setPeopleCount] = useState(2);
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [selectedActivities, setSelectedActivities] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [homeLoading, setHomeLoading] = useState(true);
  const [surprising, setSurprising] = useState(false);
  const [locationHint, setLocationHint] = useState("");

  const [suggestions, setSuggestions] = useState<RestaurantListItem[]>([]);
  const [pregeneratedCombos, setPregeneratedCombos] = useState<
    Record<string, MealOption[]>
  >({});

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<RestaurantListItem | null>(null);
  const [loadingCombos, setLoadingCombos] = useState(false);
  const [combos, setCombos] = useState<MealOption[]>([]);

  // Animations
  const scrollY = useSharedValue(0);
  const pulseScale = useSharedValue(1);
  const timeLabel = getTimeLabel();

  const scrollHandler = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  async function loadHomeData(refresh = false) {
    if (refresh) setRefreshing(true);
    else setHomeLoading(true);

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
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.015, { duration: 1100 }),
        withTiming(1, { duration: 1100 }),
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
      const pregenBudget = budgetAmount;
      const pregenPeople = peopleCount;
      const pregenMeal = selectedMealType;

      for (const r of suggestions) {
        if (!isActive) break;
        const cacheKey = `combos_${weekSeed}_${r.id}_${pregenBudget}_${pregenPeople}_${pregenMeal}`;
        try {
          const cached = await AsyncStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (isActive) setPregeneratedCombos((prev) => ({ ...prev, [r.id]: parsed }));
            continue;
          }
          const generated = await generateRestaurantCombos(
            r.name,
            pregenBudget,
            pregenPeople,
            [],
            [],
            pregenMeal,
          );
          if (isActive) {
            setPregeneratedCombos((prev) => ({ ...prev, [r.id]: generated }));
            AsyncStorage.setItem(cacheKey, JSON.stringify(generated)).catch((e) =>
              console.error("Cache save error:", e),
            );
          }
        } catch (error) {
          console.error(`Failed to pregenerate combos for ${r.name}:`, error);
        }
      }
    };

    setPregeneratedCombos({});
    fetchCombos();
    return () => {
      isActive = false;
    };
  }, [suggestions, budgetAmount, peopleCount, selectedMealType]);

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
      const pregenBudget = budgetAmount;
      const pregenPeople = peopleCount;
      const cacheKey = `combos_${weekSeed}_${restaurant.id}_${pregenBudget}_${pregenPeople}_${selectedMealType}`;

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
        [],
        [],
        selectedMealType,
      );
      setCombos(generatedCombos);
      setPregeneratedCombos((prev) => ({ ...prev, [restaurant.id]: generatedCombos }));
      AsyncStorage.setItem(cacheKey, JSON.stringify(generatedCombos)).catch((e) =>
        console.error("Cache save error:", e),
      );
    } catch (error) {
      console.error("Failed to generate combos:", error);
    } finally {
      setLoadingCombos(false);
    }
  };

  const vibeParam = selectedVibes.join(",").toLowerCase();
  const cuisineParam = selectedCuisines.join(",").toLowerCase();
  const activityParam = selectedActivities.join(",").toLowerCase();
  const stopsParam = 3;
  const planUrl = `/plan?budget=${budgetAmount}&vibe=${vibeParam}&people=${peopleCount}&stops=${stopsParam}&cuisine=${cuisineParam}&activity=${activityParam}`;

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
      trackEvent("surprise_me_failed", { message: error?.message ?? "unknown" }).catch(
        () => {},
      );
    } finally {
      setSurprising(false);
    }
  };

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulseScale.value }] }));

  // ── Reusable chip ──
  const Chip = ({
    label,
    active,
    onPress,
  }: {
    label: string;
    active: boolean;
    onPress: () => void;
  }) => (
    <PressableScale
      onPress={onPress}
      style={{
        borderWidth: 1.5,
        borderColor: colors.textPrimary,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 4,
        backgroundColor: active ? colors.accent : colors.surface,
      }}
    >
      <Text
        style={{
          fontFamily: mono,
          fontSize: 12,
          fontWeight: "700",
          color: active ? colors.background : colors.textPrimary,
          letterSpacing: TRACK.label,
        }}
      >
        {label}
      </Text>
    </PressableScale>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Animated.ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={{ paddingBottom: 140 }}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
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
        {/* ── Cinematic hero ── */}
        <ParallaxHero
          height={HERO_HEIGHT}
          scrollY={scrollY}
          video={brandMedia.heroVideo}
          image={brandMedia.heroImage}
          contentAlign="center"
        >
          <View style={{ paddingHorizontal: 18, alignItems: "center" }}>
            <View
              style={{
                alignSelf: "center",
                alignItems: "center",
                backgroundColor: "rgba(20,18,16,0.45)",
                borderWidth: 1,
                borderColor: "rgba(232,226,209,0.35)",
                borderRadius: 6,
                paddingHorizontal: 22,
                paddingVertical: 16,
                overflow: "hidden",
              }}
            >
              <ScanlineOverlay opacity={0.08} color="#000" />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: "#D6A278",
                  letterSpacing: TRACK.wide,
                  marginBottom: 8,
                  textAlign: "center",
                }}
              >
                ● LIVE // CITY PULSE
              </Text>
              <ExtrudedText color="#F4F1EA" shadowColor="#C98E63" fontSize={42} depth={4} step={2}>
                WE OUTSIDE
              </ExtrudedText>
              <View style={{ width: 220, marginTop: 8 }}>
                <Marquee
                  text="DISCOVERY ENGINE · VER 3.0 · FIND YOUR NEXT SPOT · "
                  color="rgba(244,241,234,0.75)"
                />
              </View>
            </View>

            {/* Context chips */}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 8,
                marginTop: 14,
              }}
            >
              {[
                { icon: Clock3, text: timeLabel.toUpperCase() },
                { icon: Users, text: peopleCount === 1 ? "SOLO" : `${peopleCount} PEOPLE` },
                ...(locationHint ? [{ icon: MapPin, text: locationHint.toUpperCase() }] : []),
              ].map(({ icon: Icon, text }, i) => (
                <View
                  key={i}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    backgroundColor: "rgba(20,18,16,0.5)",
                    borderWidth: 1,
                    borderColor: "rgba(232,226,209,0.3)",
                    borderRadius: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Icon size={11} color="#F4F1EA" />
                  <Text style={{ fontFamily: mono, fontSize: 9, color: "#F4F1EA", letterSpacing: 1 }}>
                    {text}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </ParallaxHero>

        <BrandedRefreshBanner active={refreshing} />

        {/* ── Mode toggle ── */}
        <View style={{ paddingHorizontal: 16, marginTop: 22 }}>
          <OffsetShadowCard depth={DEPTH.sm} radius={6} contentStyle={{ padding: 5 }}>
            <View style={{ flexDirection: "row", gap: 5 }}>
              {([
                { key: "meal", label: "🍽  JUST A MEAL" },
                { key: "plan", label: "🌙  PLAN THE NIGHT" },
              ] as const).map((m) => {
                const active = homeMode === m.key;
                return (
                  <PressableScale
                    key={m.key}
                    scaleTo={0.97}
                    onPress={() => setHomeMode(m.key)}
                    style={{
                      flex: 1,
                      paddingVertical: 13,
                      borderRadius: 4,
                      alignItems: "center",
                      backgroundColor: active ? colors.textPrimary : "transparent",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        fontWeight: "900",
                        color: active ? colors.background : colors.textPrimary,
                        letterSpacing: 1,
                      }}
                    >
                      {m.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </OffsetShadowCard>
        </View>

        {homeMode === "plan" && (
          <>
            {/* Smart start */}
            <Animated.View
              entering={FadeInDown.delay(80).springify()}
              style={{ paddingHorizontal: 16, marginTop: 26 }}
            >
              <OffsetShadowCard fill={colors.surface} contentStyle={{ padding: 18 }}>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.accent,
                    letterSpacing: TRACK.wide,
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
                  Pull from your saved preferences, location, and the current time when
                  you do not want to tune every field.
                </Text>

                <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
                  <View style={{ flex: 1.15 }}>
                    <OffsetShadowCard
                      depth={DEPTH.sm}
                      fill={colors.textPrimary}
                      onPress={handleSurpriseMe}
                      contentStyle={{ padding: 14 }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Compass size={16} color={colors.background} />
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 11,
                            fontWeight: "900",
                            color: colors.background,
                            letterSpacing: TRACK.label,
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
                          opacity: 0.85,
                        }}
                      >
                        One tap from your defaults, GPS area, and time of day.
                      </Text>
                    </OffsetShadowCard>
                  </View>

                  <View style={{ flex: 1 }}>
                    <OffsetShadowCard
                      depth={DEPTH.sm}
                      fill={colors.background}
                      onPress={() => {
                        trackEvent("concierge_entry_opened", { from: "home" }).catch(() => {});
                        router.push("/concierge");
                      }}
                      contentStyle={{ padding: 14 }}
                    >
                      <MessageCircleMore size={16} color={colors.textPrimary} />
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          fontWeight: "900",
                          color: colors.textPrimary,
                          letterSpacing: TRACK.label,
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
                        Type a request and drill into 2–3 AI-built routes.
                      </Text>
                    </OffsetShadowCard>
                  </View>
                </View>
              </OffsetShadowCard>
            </Animated.View>

            {/* [01] Budget */}
            <View style={{ paddingHorizontal: 16, marginTop: 34 }}>
              <SectionLabel index="01" title="Set the Budget" />
              <OffsetShadowCard fill={colors.surface} contentStyle={{ padding: 20 }}>
                <Text style={{ fontFamily: mono, fontSize: 30, fontWeight: "900", color: colors.textPrimary }}>
                  ${budgetAmount}
                </Text>
                <WebSafeSlider
                  minimumValue={10}
                  maximumValue={300}
                  step={5}
                  value={budgetAmount}
                  onValueChange={setBudgetAmount}
                  minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.textPrimary}
                  style={{ width: "100%", height: 30, marginTop: 8 }}
                />
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>$ (BROKE)</Text>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>$$$ (BALLIN')</Text>
                </View>
              </OffsetShadowCard>
            </View>

            {/* [02] Party size */}
            <View style={{ paddingHorizontal: 16, marginTop: 34 }}>
              <SectionLabel index="02" title="Party Size" />
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <View key={n} style={{ flex: 1 }}>
                    <OffsetShadowCard
                      depth={DEPTH.sm}
                      fill={peopleCount === n ? colors.accent : colors.surface}
                      onPress={() => setPeopleCount(n)}
                      contentStyle={{ paddingVertical: 14, alignItems: "center" }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 18,
                          fontWeight: "700",
                          color: peopleCount === n ? colors.background : colors.textPrimary,
                        }}
                      >
                        {n === 5 ? "5+" : String(n)}
                      </Text>
                    </OffsetShadowCard>
                  </View>
                ))}
              </View>
            </View>

            {/* [03] Vibe */}
            <View style={{ paddingHorizontal: 16, marginTop: 34 }}>
              <SectionLabel index="03" title="Choose the Vibe" />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {VIBE_CHIPS.map((vibe) => (
                  <Chip
                    key={vibe}
                    label={vibe}
                    active={selectedVibes.includes(vibe)}
                    onPress={() =>
                      setSelectedVibes((prev) =>
                        prev.includes(vibe) ? prev.filter((v) => v !== vibe) : [...prev, vibe],
                      )
                    }
                  />
                ))}
              </View>
            </View>

            {/* [04] Cuisines */}
            <View style={{ paddingHorizontal: 16, marginTop: 34 }}>
              <SectionLabel index="04" title="Cuisines & Countries" />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {CUISINE_CHIPS.map((cuisine) => (
                  <Chip
                    key={cuisine}
                    label={cuisine}
                    active={selectedCuisines.includes(cuisine)}
                    onPress={() =>
                      setSelectedCuisines((prev) =>
                        prev.includes(cuisine) ? prev.filter((c) => c !== cuisine) : [...prev, cuisine],
                      )
                    }
                  />
                ))}
              </View>
            </View>

            {/* [05] Activities */}
            <View style={{ paddingHorizontal: 16, marginTop: 34 }}>
              <SectionLabel index="05" title="Activities" />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {ACTIVITY_CHIPS.map((activity) => (
                  <Chip
                    key={activity}
                    label={activity}
                    active={selectedActivities.includes(activity)}
                    onPress={() =>
                      setSelectedActivities((prev) =>
                        prev.includes(activity) ? prev.filter((a) => a !== activity) : [...prev, activity],
                      )
                    }
                  />
                ))}
              </View>
            </View>
          </>
        )}

        {homeMode === "meal" && (
          <Animated.View entering={FadeInDown.springify()} style={{ paddingHorizontal: 16, marginTop: 30 }}>
            <SectionLabel index="01" title="Pick a Meal" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
              {["breakfast", "lunch", "dinner", "snack", "drinks"].map((meal) => (
                <Chip
                  key={meal}
                  label={meal.toUpperCase()}
                  active={selectedMealType === meal}
                  onPress={() => setSelectedMealType(meal)}
                />
              ))}
            </ScrollView>

            {/* Budget */}
            <View style={{ marginTop: 26 }}>
              <SectionLabel index="02" title="Per-Person Budget" />
              <OffsetShadowCard fill={colors.surface} contentStyle={{ padding: 20 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ fontFamily: mono, fontSize: 13, color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 1 }}>
                    Budget
                  </Text>
                  <Text style={{ fontFamily: mono, fontSize: 26, fontWeight: "900", color: colors.textPrimary }}>
                    ${budgetAmount}
                  </Text>
                </View>
                <WebSafeSlider
                  minimumValue={10}
                  maximumValue={150}
                  step={5}
                  value={budgetAmount}
                  onValueChange={setBudgetAmount}
                  minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.textPrimary}
                  style={{ width: "100%", height: 30, marginTop: 14 }}
                />
              </OffsetShadowCard>
            </View>

            {/* Party size */}
            <View style={{ marginTop: 26 }}>
              <SectionLabel index="03" title="Party Size" />
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <View key={n} style={{ flex: 1 }}>
                    <OffsetShadowCard
                      depth={DEPTH.sm}
                      fill={peopleCount === n ? colors.accent : colors.surface}
                      onPress={() => setPeopleCount(n)}
                      contentStyle={{ paddingVertical: 14, alignItems: "center" }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 16,
                          fontWeight: "700",
                          color: peopleCount === n ? colors.background : colors.textPrimary,
                        }}
                      >
                        {n === 5 ? "5+" : String(n)}
                      </Text>
                    </OffsetShadowCard>
                  </View>
                ))}
              </View>
            </View>
          </Animated.View>
        )}

        {/* Craving rail */}
        {homeMode === "meal" && (
          <View style={{ paddingHorizontal: 16, marginTop: 34 }}>
            <SectionLabel
              index="04"
              title="What Are You Craving?"
              subtitle="Pick a dish · see where to get it within budget"
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: 16, paddingTop: 4, paddingBottom: 8 }}>
              {FOOD_CHIPS.map((chip) => {
                const art = brandMedia.food[chip.key];
                return (
                  <TiltCard key={chip.key} passThroughTap maxTilt={14}>
                    <OffsetShadowCard
                      depth={DEPTH.sm}
                      fill={colors.surface}
                      radius={6}
                      onPress={() => {
                        router.push(`/food-category?category=${chip.key}&budget=${budgetAmount}`);
                      }}
                      contentStyle={{ width: 116, alignItems: "center", paddingBottom: 10 }}
                    >
                      {art ? (
                        <Image
                          source={art}
                          style={{ width: 116, height: 96, borderTopLeftRadius: 6, borderTopRightRadius: 6 }}
                          contentFit="cover"
                          transition={250}
                        />
                      ) : (
                        <View style={{ width: 116, height: 96, alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ fontSize: 40 }}>{chip.emoji}</Text>
                        </View>
                      )}
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          fontWeight: "700",
                          color: colors.textPrimary,
                          textTransform: "uppercase",
                          letterSpacing: 1,
                          marginTop: 8,
                        }}
                      >
                        {chip.label}
                      </Text>
                    </OffsetShadowCard>
                  </TiltCard>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Suggestions */}
        {homeLoading ? (
          <View style={{ marginTop: 36, paddingHorizontal: 16, gap: 12 }}>
            <ShimmerSkeleton height={170} radius={8} />
            <ShimmerSkeleton height={170} radius={8} />
          </View>
        ) : suggestions.length > 0 ? (
          <View style={{ marginTop: 38, paddingHorizontal: 16 }}>
            <SectionLabel index={homeMode === "meal" ? "05" : "06"} title="Tonight's Picks" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingTop: 4, paddingBottom: 10, paddingRight: 8 }}>
              {suggestions.map((r, i) => (
                <Animated.View key={r.id} entering={FadeInDown.delay(i * 90).springify()}>
                  <TiltCard passThroughTap maxTilt={10}>
                    <OffsetShadowCard
                      fill={colors.surface}
                      radius={6}
                      onPress={() => handleRestaurantPress(r)}
                      contentStyle={{ width: 200, overflow: "hidden" }}
                    >
                      <View style={{ height: 130 }}>
                        <Image
                          source={{ uri: r.image }}
                          style={{ width: "100%", height: 130 }}
                          contentFit="cover"
                          placeholder={`https://picsum.photos/seed/${r.slug}/400/300`}
                          cachePolicy="memory-disk"
                          transition={250}
                        />
                        <ScanlineOverlay opacity={0.05} />
                        <View style={{ position: "absolute", top: 8, right: 8, backgroundColor: "rgba(20,18,16,0.7)", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 }}>
                          <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: "900", color: "#F4F1EA" }}>
                            ★ {r.rating.toFixed(1)}
                          </Text>
                        </View>
                      </View>
                      <View style={{ padding: 12, borderTopWidth: 1.5, borderTopColor: colors.textPrimary }}>
                        <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: "700", color: colors.textPrimary, textTransform: "uppercase" }} numberOfLines={1}>
                          {r.name}
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }} numberOfLines={1}>
                            {r.location}
                          </Text>
                          <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: "900", color: colors.accent }}>
                            {r.priceLevel}
                          </Text>
                        </View>
                      </View>
                    </OffsetShadowCard>
                  </TiltCard>
                </Animated.View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Generate master plan */}
        <View style={{ paddingHorizontal: 16, marginTop: 42 }}>
          <Animated.View style={pulseStyle}>
            <OffsetShadowCard
              depth={DEPTH.lg}
              fill={colors.textPrimary}
              shadowColor={colors.accent}
              onPress={() => {
                blurActiveElementWeb();
                trackEvent("manual_plan_started", {
                  budget: budgetAmount,
                  people: peopleCount,
                  stops: stopsParam,
                  vibe_count: selectedVibes.length,
                  cuisine_count: selectedCuisines.length,
                  multi_stop: stopsParam > 1,
                }).catch(() => {});
                router.push(planUrl as any);
              }}
              contentStyle={{ paddingVertical: 20, alignItems: "center", overflow: "hidden" }}
            >
              <ScanlineOverlay opacity={0.08} color={isDark ? "#000" : "#fff"} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 20,
                  fontWeight: "900",
                  color: colors.background,
                  textTransform: "uppercase",
                  letterSpacing: 4,
                }}
              >
                GENERATE MASTER PLAN _
              </Text>
            </OffsetShadowCard>
          </Animated.View>
        </View>

        {/* Footer */}
        <View style={{ alignItems: "center", marginTop: 50, paddingHorizontal: 16 }}>
          <View style={{ borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 4, marginBottom: 8, borderRadius: 4 }}>
            <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>
              ID: 0x4F2A // STATUS: STANDBY
            </Text>
          </View>
          <Text style={{ fontFamily: mono, fontSize: 8, color: colors.border, letterSpacing: 2, textTransform: "uppercase" }}>
            Proprietary Interface // (C) 2026 WE OUTSIDE INC.
          </Text>
        </View>
      </Animated.ScrollView>

      {/* ── Combo modal ── */}
      <Modal
        animationType="slide"
        transparent
        visible={modalVisible}
        onRequestClose={() => {
          blurActiveElementWeb();
          setModalVisible(false);
        }}
      >
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: "flex-end" }}>
          <View
            style={{
              backgroundColor: colors.background,
              borderTopWidth: 2,
              borderLeftWidth: 2,
              borderRightWidth: 2,
              borderColor: colors.textPrimary,
              borderTopLeftRadius: 10,
              borderTopRightRadius: 10,
              padding: 24,
              height: "85%",
              overflow: "hidden",
            }}
          >
            <ScanlineOverlay opacity={0.04} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.accent, textTransform: "uppercase", marginBottom: 4, letterSpacing: 1 }}>
                  AI {selectedMealType.toUpperCase()} SUGGESTIONS // ${budgetAmount} · {peopleCount === 1 ? "1 PERSON" : `${peopleCount} PEOPLE`}
                </Text>
                <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: "900", color: colors.textPrimary, textTransform: "uppercase" }} numberOfLines={1}>
                  {selectedRestaurant?.name}
                </Text>
              </View>
              <PressableScale
                onPress={() => {
                  blurActiveElementWeb();
                  setModalVisible(false);
                }}
                style={{ padding: 8 }}
              >
                <X color={colors.textPrimary} size={24} />
              </PressableScale>
            </View>

            {loadingCombos ? (
              <View style={{ flex: 1, gap: 16, paddingTop: 24 }}>
                <ShimmerSkeleton height={72} radius={8} />
                <ShimmerSkeleton height={136} radius={8} />
                <ShimmerSkeleton height={136} radius={8} />
              </View>
            ) : combos.length > 0 ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 18, paddingBottom: 40 }}>
                {combos.map((combo, idx) => (
                  <OffsetShadowCard key={idx} depth={DEPTH.sm} fill={colors.surface} contentStyle={{ padding: 16 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                      <Text style={{ fontFamily: mono, fontSize: 15, fontWeight: "700", color: colors.textPrimary, textTransform: "uppercase", flex: 1, paddingRight: 8 }}>
                        {combo.combo_name}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: "900", color: colors.accent }}>
                        ${combo.combo_total.toFixed(2)}
                      </Text>
                    </View>
                    <View style={{ gap: 8 }}>
                      {combo.items.map((item, itemIdx) => (
                        <View key={itemIdx} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, gap: 6, paddingRight: 8 }}>
                            {item.is_extra ? (
                              <Text style={{ fontFamily: mono, fontSize: 8, color: "#f87171", borderWidth: 1, borderColor: "#451a1a", backgroundColor: "#2a0808", paddingHorizontal: 4, paddingVertical: 1 }}>
                                OVER BUDGET
                              </Text>
                            ) : (
                              <Text style={{ fontFamily: mono, fontSize: 12, color: colors.accent }}>›</Text>
                            )}
                            <Text style={{ fontFamily: mono, fontSize: 12, color: item.is_extra ? "#f87171" : colors.textPrimary, flex: 1 }}>
                              {item.dish}
                            </Text>
                          </View>
                          <Text style={{ fontFamily: mono, fontSize: 12, color: item.is_extra ? "#f87171" : colors.textPrimary }}>
                            {item.is_extra ? "+" : ""}${item.price.toFixed(2)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </OffsetShadowCard>
                ))}

                <OffsetShadowCard
                  depth={DEPTH.sm}
                  fill={colors.textPrimary}
                  onPress={() => {
                    blurActiveElementWeb();
                    setModalVisible(false);
                    if (selectedRestaurant) router.push(`/restaurant/${selectedRestaurant.slug}`);
                  }}
                  contentStyle={{ paddingVertical: 16, alignItems: "center" }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: "700", color: colors.background, textTransform: "uppercase", letterSpacing: 1 }}>
                    VIEW FULL MENU →
                  </Text>
                </OffsetShadowCard>
              </ScrollView>
            ) : (
              <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
                <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textSecondary, textTransform: "uppercase" }}>
                  NO COMBOS FOUND FOR THIS BUDGET.
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

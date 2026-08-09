import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import {
  Copy,
  Locate,
  Radar,
  Search,
  Sparkles,
  Utensils,
  X,
} from "lucide-react-native";
import { Circle, MapView, Marker } from "@/components/MapView";
import { WebSafeSlider } from "@/components/WebSafeSlider";
import { SignInPrompt } from "@/components/SignInPrompt";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import * as Clipboard from "expo-clipboard";
import { DEFAULT_MAP_REGION } from "@/lib/location-config";
import { generateRestaurantCombos, type MealOption } from "@/lib/ai-planner";
import {
  getMapPopularitySnapshot,
  occupancyColor,
  type PopularityMapSpot,
} from "@/lib/occupancy";
import {
  getAllRestaurants,
  getDistanceKm,
  type RestaurantListItem,
} from "@/lib/restaurants";
import { sans, serif, RADIUS, SOFT_SHADOW, SOFT_SHADOW_SM } from "@/lib/design";

function blurActiveElementWeb() {
  if (Platform.OS !== "web") return;
  (globalThis as any)?.document?.activeElement?.blur?.();
}

type SortMode = "distance" | "rating" | "price";

function buildSplitCopyText(
  restaurantName: string,
  combo: MealOption,
  people: number,
): string {
  return [
    `${restaurantName} - ${combo.combo_name}`,
    `Total: $${combo.combo_total.toFixed(2)}`,
    `Split ${people} ways: $${(combo.combo_total / Math.max(people, 1)).toFixed(2)} each`,
  ].join("\n");
}

export default function InteractiveMapScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const router = useRouter();
  const [spots, setSpots] = useState<PopularityMapSpot[]>([]);
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);
  const [allRestaurants, setAllRestaurants] = useState<RestaurantListItem[]>([]);
  const [search, setSearch] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [previewSpot, setPreviewSpot] = useState<PopularityMapSpot | null>(null);
  const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantListItem | null>(null);
  const [comboBudget, setComboBudget] = useState(30);
  const [comboPeople, setComboPeople] = useState(2);
  const [comboState, setComboState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [combos, setCombos] = useState<MealOption[]>([]);
  const [comboError, setComboError] = useState("");
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [radiusKm, setRadiusKm] = useState(3);
  const [showRadiusControl, setShowRadiusControl] = useState(false);
  const [showPlanPanel, setShowPlanPanel] = useState(false);
  const [planBudget, setPlanBudget] = useState(50);
  const [planPeople, setPlanPeople] = useState(2);
  const [locating, setLocating] = useState(false);
  const [heatmapEnabled, setHeatmapEnabled] = useState(true);
  const [filterOpenNow, setFilterOpenNow] = useState(false);
  const [filterUnder20, setFilterUnder20] = useState(false);
  const [filterTopRated, setFilterTopRated] = useState(false);
  const [filterNewThisMonth, setFilterNewThisMonth] = useState(false);
  const [dietaryFilters, setDietaryFilters] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>("distance");

  const mapRef = useRef<any>(null);
  const initialRegion = DEFAULT_MAP_REGION;
  const [webRegion, setWebRegion] = useState(initialRegion);

  const animateTo = useCallback((lat: number, lng: number, delta = 0.02) => {
    if (Platform.OS === "web") {
      setWebRegion({ latitude: lat, longitude: lng, latitudeDelta: delta, longitudeDelta: delta });
    } else {
      mapRef.current?.animateToRegion({ latitude: lat, longitude: lng, latitudeDelta: delta, longitudeDelta: delta }, 400);
    }
  }, []);

  // ── Draggable popup card ──
  const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
  const CARD_W = Math.min(SCREEN_W - 32, 340);
  const CARD_H_EST = 230;
  const INITIAL_CARD_X = (SCREEN_W - CARD_W) / 2;
  const INITIAL_CARD_Y = SCREEN_H - CARD_H_EST - 110;

  const dragPos = useRef(new Animated.ValueXY({ x: INITIAL_CARD_X, y: INITIAL_CARD_Y })).current;
  const lastCardPos = useRef({ x: INITIAL_CARD_X, y: INITIAL_CARD_Y });
  const previewSpotRef = useRef(previewSpot);
  previewSpotRef.current = previewSpot;

  useEffect(() => {
    if (previewSpot) {
      dragPos.stopAnimation();
      dragPos.setValue({ x: INITIAL_CARD_X, y: INITIAL_CARD_Y });
      lastCardPos.current = { x: INITIAL_CARD_X, y: INITIAL_CARD_Y };
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewSpot?.id]);

  const previewPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 8 || Math.abs(gs.dy) > 8,
      onPanResponderGrant: () => {
        dragPos.setOffset(lastCardPos.current);
        dragPos.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_, gs) => {
        dragPos.setValue({ x: gs.dx, y: gs.dy });
        if (Platform.OS === "web" && previewSpotRef.current) {
          const spot = previewSpotRef.current;
          const cardCX = lastCardPos.current.x + CARD_W / 2 + gs.dx;
          const cardCY = lastCardPos.current.y + CARD_H_EST / 2 + gs.dy;
          const dx = (cardCX - SCREEN_W / 2) / SCREEN_W;
          const dy = (cardCY - SCREEN_H / 2) / SCREEN_H;
          animateTo(spot.latitude + dy * 0.05, spot.longitude - dx * 0.05, 0.02);
        }
      },
      onPanResponderRelease: (_, gs) => {
        const rawX = lastCardPos.current.x + gs.dx;
        const rawY = lastCardPos.current.y + gs.dy;
        const clampedX = Math.max(8, Math.min(SCREEN_W - CARD_W - 8, rawX));
        const clampedY = Math.max(90, Math.min(SCREEN_H - CARD_H_EST - 60, rawY));
        dragPos.flattenOffset();
        Animated.spring(dragPos, { toValue: { x: clampedX, y: clampedY }, useNativeDriver: false, bounciness: 4 }).start();
        lastCardPos.current = { x: clampedX, y: clampedY };
        if (previewSpotRef.current) {
          const spot = previewSpotRef.current;
          const cardCX = clampedX + CARD_W / 2;
          const cardCY = clampedY + CARD_H_EST / 2;
          const dx = (cardCX - SCREEN_W / 2) / SCREEN_W;
          const dy = (cardCY - SCREEN_H / 2) / SCREEN_H;
          animateTo(spot.latitude + dy * 0.05, spot.longitude - dx * 0.05, 0.02);
        }
      },
    })
  ).current;

  useEffect(() => {
    Promise.all([getMapPopularitySnapshot(), getAllRestaurants()]).then(([mapSpots, restaurants]) => {
      setSpots(mapSpots);
      setAllRestaurants(restaurants);
    });
  }, []);

  const suggestions = useMemo(() => {
    if (!search.trim() || search.length < 2) return [];
    const q = search.toLowerCase();
    return spots
      .filter((spot) => spot.restaurantName.toLowerCase().includes(q) || spot.title.toLowerCase().includes(q))
      .slice(0, 6);
  }, [search, spots]);

  const filteredSpots = useMemo(() => {
    const now = new Date();
    let result = [...spots];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((spot) =>
        `${spot.restaurantName} ${spot.title} ${spot.category}`.toLowerCase().includes(q),
      );
    }

    if (userLocation && showRadiusControl) {
      result = result.filter((spot) =>
        getDistanceKm(userLocation.latitude, userLocation.longitude, spot.latitude, spot.longitude) <= radiusKm,
      );
    }

    if (filterOpenNow) result = result.filter((spot) => spot.isOpenNow === true);
    if (filterUnder20) result = result.filter((spot) => spot.costPerPerson <= 20);
    if (filterTopRated) result = result.filter((spot) => spot.rating >= 4.4);
    if (filterNewThisMonth) {
      result = result.filter((spot) => {
        const diffDays = Math.floor((now.getTime() - new Date(spot.createdAt).getTime()) / (1000 * 60 * 60 * 24));
        return diffDays <= 31;
      });
    }
    if (dietaryFilters.length) {
      result = result.filter((spot) => dietaryFilters.every((diet) => spot.dietaryTags.includes(diet)));
    }

    result.sort((a, b) => {
      if (sortMode === "rating") return b.rating - a.rating;
      if (sortMode === "price") return a.costPerPerson - b.costPerPerson;
      if (!userLocation) return b.rating - a.rating;
      return (
        getDistanceKm(userLocation.latitude, userLocation.longitude, a.latitude, a.longitude) -
        getDistanceKm(userLocation.latitude, userLocation.longitude, b.latitude, b.longitude)
      );
    });

    return result;
  }, [dietaryFilters, filterNewThisMonth, filterOpenNow, filterTopRated, filterUnder20, radiusKm, search, showRadiusControl, sortMode, spots, userLocation]);

  function toggleDietaryFilter(tag: string) {
    setDietaryFilters((prev) => (prev.includes(tag) ? prev.filter((e) => e !== tag) : [...prev, tag]));
  }

  function selectSpot(spot: PopularityMapSpot) {
    blurActiveElementWeb();
    setSearch(spot.restaurantName);
    setShowSuggestions(false);
    setPreviewSpot(spot);
    animateTo(spot.latitude, spot.longitude, 0.02);
  }

  function openComboSheet(spot: PopularityMapSpot) {
    if (!session) {
      setShowSignInPrompt(true);
      return;
    }
    const restaurant = allRestaurants.find((e) => e.slug === spot.slug || e.name === spot.restaurantName);
    if (!restaurant) return;
    blurActiveElementWeb();
    setPreviewSpot(null);
    setSelectedRestaurant(restaurant);
    setCombos([]);
    setComboState("idle");
    setComboError("");
    animateTo(spot.latitude, spot.longitude, 0.02);
  }

  async function fetchCombos() {
    if (!selectedRestaurant) return;
    setComboState("loading");
    setComboError("");
    try {
      const result = await generateRestaurantCombos(selectedRestaurant.name, comboBudget, comboPeople);
      setCombos(result);
      setComboState("ready");
    } catch (err: any) {
      setComboError(err?.message ?? "Failed to generate combos.");
      setComboState("error");
    }
  }

  function closeSheet() {
    blurActiveElementWeb();
    setSelectedRestaurant(null);
    setCombos([]);
    setComboState("idle");
  }

  async function handleCopySplit(combo: MealOption) {
    if (!selectedRestaurant) return;
    await Clipboard.setStringAsync(buildSplitCopyText(selectedRestaurant.name, combo, comboPeople));
  }

  function requestLocation() {
    setLocating(true);
    if (Platform.OS === "web") {
      if (!navigator.geolocation) { setLocating(false); return; }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const nextLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude };
          setUserLocation(nextLocation);
          animateTo(nextLocation.latitude, nextLocation.longitude, 0.05);
          setShowRadiusControl(true);
          setLocating(false);
        },
        () => setLocating(false),
        { enableHighAccuracy: true, timeout: 10000 },
      );
      return;
    }
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") { setLocating(false); return; }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
        const nextLocation = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        setUserLocation(nextLocation);
        animateTo(nextLocation.latitude, nextLocation.longitude, 0.05);
        setShowRadiusControl(true);
      } finally {
        setLocating(false);
      }
    })();
  }

  const nearbyCount = filteredSpots.length;

  // The planner is radius-only — it ignores the Open Now / price / dietary
  // chips, so `nearbyCount` (which honours them) would overstate its pool.
  const radiusSpotCount = useMemo(() => {
    if (!userLocation) return 0;
    return spots.filter(
      (spot) =>
        getDistanceKm(userLocation.latitude, userLocation.longitude, spot.latitude, spot.longitude) <= radiusKm,
    ).length;
  }, [radiusKm, spots, userLocation]);

  function openPlanFromRadius() {
    if (!userLocation) return;
    setShowPlanPanel(false);
    router.push({
      pathname: "/plan",
      params: {
        budget: String(planBudget),
        people: String(planPeople),
        lat: String(userLocation.latitude),
        lng: String(userLocation.longitude),
        radiusKm: String(radiusKm),
        mealType: "dinner",
        // One stop = a meal, same as the plan tab's no-activity case.
        stops: "1",
        // Nonce: without it a second tap with identical settings pushes the
        // same params and the plan tab treats it as "already generated".
        run: String(Date.now()),
      },
    });
  }

  // Shared chip style helper
  function chipStyle(active: boolean) {
    return {
      marginRight: 8,
      borderRadius: RADIUS.pill,
      backgroundColor: active ? colors.accent : colors.surface,
      paddingHorizontal: 12,
      paddingVertical: 7,
      ...SOFT_SHADOW_SM,
    };
  }

  function chipText(active: boolean) {
    return {
      fontFamily: sans,
      fontSize: 11.5,
      fontWeight: "600" as const,
      color: active ? "#FFFFFF" : colors.textSecondary,
    };
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        initialRegion={initialRegion}
        {...(Platform.OS === "web" ? { region: webRegion } : {})}
        mapType="standard"
        userLocation={userLocation}
        radiusMeters={showRadiusControl ? radiusKm * 1000 : undefined}
      >
        {heatmapEnabled
          ? filteredSpots.map((spot) => (
              <Circle
                key={`heat-${spot.id}`}
                center={{ latitude: spot.latitude, longitude: spot.longitude }}
                radius={120 + (spot.currentBusyness ?? 0) * 10}
                fillColor={`${occupancyColor(spot.currentLevel)}33`}
                strokeColor={occupancyColor(spot.currentLevel)}
                strokeWidth={1}
              />
            ))
          : null}

        {filteredSpots.map((spot) => (
          <Marker
            key={spot.id}
            coordinate={{ latitude: spot.latitude, longitude: spot.longitude }}
            onPress={() => selectSpot(spot)}
          />
        ))}
      </MapView>

      {/* Search + filters overlay */}
      <View style={{ position: "absolute", top: 48, left: 16, right: 16, zIndex: 20 }}>
        {/* Search bar — pill with soft shadow */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: colors.surface,
            borderRadius: RADIUS.xxl,
            paddingHorizontal: 14,
            paddingVertical: 10,
            ...SOFT_SHADOW,
          }}
        >
          <Search size={16} color={colors.textSecondary} />
          <TextInput
            style={{ flex: 1, marginLeft: 10, color: colors.textPrimary, fontFamily: sans, fontSize: 13, borderWidth: 0, outlineStyle: "none" } as any}
            placeholder="Search restaurants…"
            placeholderTextColor={colors.textSecondary}
            value={search}
            onChangeText={(text) => { setSearch(text); setShowSuggestions(true); }}
            onFocus={() => setShowSuggestions(true)}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => { setSearch(""); setShowSuggestions(false); }}>
              <X size={14} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Suggestions dropdown */}
        {showSuggestions && suggestions.length > 0 ? (
          <View
            style={{
              marginTop: 6,
              backgroundColor: colors.surface,
              borderRadius: RADIUS.xl,
              overflow: "hidden",
              ...SOFT_SHADOW,
            }}
          >
            {suggestions.map((spot, index) => (
              <Pressable
                key={spot.id}
                onPress={() => selectSpot(spot)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  borderBottomWidth: index < suggestions.length - 1 ? 1 : 0,
                  borderBottomColor: colors.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textPrimary, fontWeight: "600" }} numberOfLines={1}>
                    {spot.restaurantName}
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, marginTop: 1 }} numberOfLines={1}>
                    {spot.currentLabel} · {spot.priceLevel}
                  </Text>
                </View>
                <Text style={{ fontFamily: sans, fontSize: 12, color: colors.accent, fontWeight: "700" }}>
                  {spot.rating.toFixed(1)}★
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ flexGrow: 0 }}>
          {[
            { label: "Open Now", active: filterOpenNow, onPress: () => setFilterOpenNow((v) => !v) },
            { label: "Under $20/pp", active: filterUnder20, onPress: () => setFilterUnder20((v) => !v) },
            { label: "Top Rated", active: filterTopRated, onPress: () => setFilterTopRated((v) => !v) },
            { label: "New This Month", active: filterNewThisMonth, onPress: () => setFilterNewThisMonth((v) => !v) },
          ].map((chip) => (
            <Pressable key={chip.label} onPress={chip.onPress} style={chipStyle(chip.active)}>
              <Text style={chipText(chip.active)}>{chip.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ flexGrow: 0 }}>
          {(["Distance", "Rating", "Price"] as const).map((label) => {
            const active = sortMode === label.toLowerCase();
            return (
              <Pressable key={label} onPress={() => setSortMode(label.toLowerCase() as SortMode)} style={chipStyle(active)}>
                <Text style={chipText(active)}>Sort: {label}</Text>
              </Pressable>
            );
          })}
          {(["Vegetarian", "Halal", "Gluten-free"] as const).map((label) => {
            const active = dietaryFilters.includes(label);
            return (
              <Pressable key={label} onPress={() => toggleDietaryFilter(label)} style={chipStyle(active)}>
                <Text style={chipText(active)}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Stats row */}
        <View style={{ marginTop: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontFamily: sans, fontSize: 11.5, color: colors.textSecondary }}>
            {nearbyCount} spot{nearbyCount === 1 ? "" : "s"}{heatmapEnabled ? " · heatmap on" : ""}
          </Text>
          <Pressable
            onPress={() => setHeatmapEnabled((v) => !v)}
            style={{
              borderRadius: RADIUS.pill,
              backgroundColor: heatmapEnabled ? colors.accent : colors.surface,
              paddingHorizontal: 12,
              paddingVertical: 6,
              ...SOFT_SHADOW_SM,
            }}
          >
            <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: heatmapEnabled ? "#FFFFFF" : colors.textSecondary }}>
              Live areas
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Radius control */}
      {showRadiusControl && userLocation ? (
        <View style={{ position: "absolute", top: 220, left: 16, right: 16, zIndex: 20 }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: RADIUS.xl,
              padding: 14,
              ...SOFT_SHADOW,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Radar size={14} color={colors.accent} />
                <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "700", color: colors.textPrimary }}>
                  Radius — {radiusKm} km
                </Text>
              </View>
              <Pressable onPress={() => setShowRadiusControl(false)}>
                <X size={14} color={colors.textSecondary} />
              </Pressable>
            </View>
            <WebSafeSlider
              minimumValue={0.5}
              maximumValue={15}
              step={0.5}
              value={radiusKm}
              onValueChange={setRadiusKm}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.accent}
              style={{ width: "100%", height: 32 }}
            />
            <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, textAlign: "center", marginTop: 4 }}>
              {nearbyCount} spot{nearbyCount === 1 ? "" : "s"} in range
            </Text>
            <Pressable
              onPress={() => setShowPlanPanel(true)}
              disabled={radiusSpotCount === 0}
              style={{
                marginTop: 10,
                borderRadius: RADIUS.pill,
                backgroundColor: colors.accent,
                paddingVertical: 9,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                gap: 7,
                opacity: radiusSpotCount === 0 ? 0.45 : 1,
              }}
            >
              <Sparkles size={13} color="#FFFFFF" />
              <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                Plan meals here
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Budget + crew popup → hands off to the plan tab, bounded by the radius */}
      <Modal
        visible={showPlanPanel}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPlanPanel(false)}
      >
        <Pressable
          onPress={() => setShowPlanPanel(false)}
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 24 }}
        >
          {/* Swallow taps inside the card so they don't dismiss it. */}
          <Pressable
            onPress={() => {}}
            style={{ backgroundColor: colors.surface, borderRadius: RADIUS.xl, padding: 20, ...SOFT_SHADOW }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: "700", color: colors.textPrimary, letterSpacing: -0.3 }}>
                Meals in this area
              </Text>
              <Pressable onPress={() => setShowPlanPanel(false)} hitSlop={8}>
                <X size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
            <Text style={{ fontFamily: sans, fontSize: 11.5, color: colors.textSecondary, marginTop: 4 }}>
              {radiusSpotCount} spot{radiusSpotCount === 1 ? "" : "s"} within {radiusKm} km of you
            </Text>

            <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", letterSpacing: 1, color: colors.textSecondary, marginTop: 20 }}>
              BUDGET
            </Text>
            <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "700", color: colors.textPrimary, marginTop: 2 }}>
              ${planBudget}
            </Text>
            <WebSafeSlider
              minimumValue={10}
              maximumValue={300}
              step={5}
              value={planBudget}
              onValueChange={(v: number) => setPlanBudget(Math.round(v))}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.accent}
              style={{ width: "100%", height: 32, marginTop: 4 }}
            />
            <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
              Total for the whole crew
            </Text>

            <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", letterSpacing: 1, color: colors.textSecondary, marginTop: 20 }}>
              CREW SIZE
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const active = planPeople === n;
                return (
                  <Pressable
                    key={n}
                    onPress={() => setPlanPeople(n)}
                    style={{
                      flex: 1,
                      paddingVertical: 12,
                      borderRadius: RADIUS.soft,
                      alignItems: "center",
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderWidth: active ? 0 : 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "700", color: active ? "#FFFFFF" : colors.textPrimary }}>
                      {n === 5 ? "5+" : String(n)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={openPlanFromRadius}
              style={{
                marginTop: 22,
                borderRadius: RADIUS.pill,
                backgroundColor: colors.accent,
                paddingVertical: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Sparkles size={15} color="#FFFFFF" />
              <Text style={{ fontFamily: sans, fontSize: 13.5, fontWeight: "700", color: "#FFFFFF" }}>
                Generate meal plans
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Locate + radius toggle FABs */}
      <View style={{ position: "absolute", right: 16, bottom: 110, gap: 10, zIndex: 10 }}>
        <Pressable
          onPress={requestLocation}
          style={{
            width: 46,
            height: 46,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: userLocation ? colors.accent : colors.surface,
            ...SOFT_SHADOW_SM,
          }}
        >
          {locating ? (
            <ActivityIndicator size="small" color={userLocation ? "#FFFFFF" : colors.textSecondary} />
          ) : (
            <Locate size={18} color={userLocation ? "#FFFFFF" : colors.textSecondary} />
          )}
        </Pressable>

        {userLocation ? (
          <Pressable
            onPress={() => setShowRadiusControl((v) => !v)}
            style={{
              width: 46,
              height: 46,
              borderRadius: RADIUS.soft,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: showRadiusControl ? colors.accent : colors.surface,
              ...SOFT_SHADOW_SM,
            }}
          >
            <Radar size={18} color={showRadiusControl ? "#FFFFFF" : colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {/* Preview popup — draggable card */}
      {previewSpot && !selectedRestaurant ? (
        <Animated.View
          style={{
            position: "absolute",
            left: dragPos.x,
            top: dragPos.y,
            width: CARD_W,
            zIndex: 20,
            ...(Platform.OS === "web" ? ({ cursor: "grab" } as object) : {}),
          }}
          {...previewPanResponder.panHandlers}
        >
          {/* Card surface */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: RADIUS.xl,
              overflow: "hidden",
              ...SOFT_SHADOW,
            }}
          >
            {/* Drag handle bar */}
            <View
              style={{
                alignItems: "center",
                paddingTop: 10,
                paddingBottom: 8,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                backgroundColor: colors.background,
                gap: 4,
              }}
            >
              <View style={{ width: 36, height: 3, backgroundColor: colors.border, borderRadius: 2 }} />
              <Text
                style={{
                  fontFamily: sans,
                  fontSize: 10,
                  color: colors.textSecondary,
                }}
              >
                ↕ drag to move
              </Text>
            </View>

            {/* Card body */}
            <View style={{ padding: 14 }}>
              {/* Name row + close */}
              <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text
                    style={{
                      fontFamily: sans,
                      fontSize: 11,
                      fontWeight: "600",
                      color: colors.textSecondary,
                      marginBottom: 3,
                    }}
                    numberOfLines={1}
                  >
                    {previewSpot.category}
                  </Text>
                  <Text
                    style={{
                      fontFamily: serif,
                      fontSize: 17,
                      fontWeight: "700",
                      color: colors.textPrimary,
                      lineHeight: 21,
                    }}
                    numberOfLines={2}
                  >
                    {previewSpot.restaurantName}
                  </Text>
                </View>

                <Pressable
                  onPress={() => { setPreviewSpot(null); setSearch(""); }}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.background,
                  }}
                >
                  <X size={12} color={colors.textPrimary} />
                </Pressable>
              </View>

              {/* Status chips */}
              <View style={{ flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                <View
                  style={{
                    backgroundColor: `${occupancyColor(previewSpot.currentLevel)}1A`,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                    borderRadius: RADIUS.pill,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sans,
                      fontSize: 10,
                      fontWeight: "700",
                      color: occupancyColor(previewSpot.currentLevel),
                    }}
                  >
                    {previewSpot.currentLabel}
                  </Text>
                </View>

                <View
                  style={{
                    backgroundColor: `${colors.accent}14`,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                    borderRadius: RADIUS.pill,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sans,
                      fontSize: 10,
                      fontWeight: "700",
                      color: colors.accent,
                    }}
                  >
                    ★ {previewSpot.rating.toFixed(1)}
                  </Text>
                </View>

                <View
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                    borderRadius: RADIUS.pill,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sans,
                      fontSize: 10,
                      fontWeight: "600",
                      color: colors.textSecondary,
                    }}
                  >
                    {previewSpot.priceLevel}
                  </Text>
                </View>

                {previewSpot.bestTimeLabel ? (
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderRadius: RADIUS.pill,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sans,
                        fontSize: 10,
                        fontWeight: "600",
                        color: colors.textSecondary,
                      }}
                    >
                      Peak {previewSpot.bestTimeLabel}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Divider */}
              <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 12 }} />

              {/* Action buttons */}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => {
                    if (!session) {
                      setShowSignInPrompt(true);
                      return;
                    }
                    router.push(`/restaurant/${previewSpot.slug}`);
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingVertical: 10,
                    alignItems: "center",
                    borderRadius: RADIUS.soft,
                    backgroundColor: pressed ? colors.background : "transparent",
                  })}
                >
                  <Text
                    style={{
                      fontFamily: sans,
                      fontSize: 12,
                      fontWeight: "600",
                      color: colors.textPrimary,
                    }}
                  >
                    View page
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => openComboSheet(previewSpot)}
                  style={{
                    flex: 1,
                    backgroundColor: colors.accent,
                    paddingVertical: 10,
                    alignItems: "center",
                    borderRadius: RADIUS.soft,
                    flexDirection: "row",
                    justifyContent: "center",
                    gap: 5,
                  }}
                >
                  <Sparkles size={11} color="#FFFFFF" />
                  <Text
                    style={{
                      fontFamily: sans,
                      fontSize: 12,
                      fontWeight: "700",
                      color: "#FFFFFF",
                    }}
                  >
                    Meal combos
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Animated.View>
      ) : null}

      {/* Combo bottom sheet */}
      {selectedRestaurant ? (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 30,
            height: "78%",
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.xxl,
            borderTopRightRadius: RADIUS.xxl,
            ...SOFT_SHADOW,
            shadowOffset: { width: 0, height: -8 },
          }}
        >
          <View style={{ alignItems: "center", paddingTop: 12, paddingBottom: 6 }}>
            <View style={{ width: 36, height: 4, borderRadius: RADIUS.pill, backgroundColor: colors.border }} />
          </View>

          <ScrollView
            style={{ flex: 1, paddingHorizontal: 20 }}
            contentContainerStyle={{ paddingBottom: 120 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 18 }}>
              <View style={{ flex: 1 }}>
                <Pressable onPress={() => router.push(`/restaurant/${selectedRestaurant.slug}`)} hitSlop={8}>
                  <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: "600", color: colors.textPrimary, textDecorationLine: "underline" }}>
                    {selectedRestaurant.name}
                  </Text>
                </Pressable>
                <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 5 }}>
                  Plan the split before the crew arrives
                </Text>
              </View>
              <Pressable onPress={closeSheet} style={{ padding: 8 }}>
                <X size={16} color={colors.textSecondary} />
              </Pressable>
            </View>

            {/* Budget + people controls */}
            <View
              style={{
                borderRadius: RADIUS.xl,
                backgroundColor: colors.background,
                padding: 16,
                marginBottom: 14,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.8 }}>Budget</Text>
                <Text style={{ fontFamily: serif, fontSize: 28, fontWeight: "600", color: colors.textPrimary }}>${comboBudget}</Text>
              </View>
              <WebSafeSlider
                minimumValue={10}
                maximumValue={150}
                step={5}
                value={comboBudget}
                onValueChange={setComboBudget}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.accent}
                style={{ width: "100%", height: 36 }}
              />

              <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                {[1, 2, 3].map((count) => (
                  <Pressable
                    key={count}
                    onPress={() => setComboPeople(count)}
                    style={{
                      flex: 1,
                      borderRadius: RADIUS.soft,
                      backgroundColor: comboPeople === count ? colors.accent : colors.surface,
                      paddingVertical: 10,
                      alignItems: "center",
                      ...(comboPeople === count ? { ...SOFT_SHADOW_SM, shadowColor: colors.accent, shadowOpacity: 0.35 } : SOFT_SHADOW_SM),
                    }}
                  >
                    <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: comboPeople === count ? "#FFFFFF" : colors.textSecondary }}>
                      {count === 1 ? "Solo" : count === 2 ? "Duo" : "Crew"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Pressable
              onPress={fetchCombos}
              style={{
                borderRadius: RADIUS.xl,
                backgroundColor: colors.accent,
                paddingVertical: 15,
                alignItems: "center",
                marginBottom: 18,
                flexDirection: "row",
                justifyContent: "center",
                gap: 8,
                ...SOFT_SHADOW_SM,
                shadowColor: colors.accent,
                shadowOpacity: 0.4,
              }}
            >
              <Sparkles size={14} color="#FFFFFF" />
              <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
                {comboState === "ready" ? "Regenerate" : "Get combos"}
              </Text>
            </Pressable>

            {comboState === "loading" ? (
              <View style={{ alignItems: "center", paddingVertical: 32, marginBottom: 16 }}>
                <ActivityIndicator size="large" color={colors.accent} />
                <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 12 }}>
                  Designing combos…
                </Text>
              </View>
            ) : null}

            {comboState === "error" ? (
              <View style={{ borderRadius: RADIUS.xl, backgroundColor: "rgba(201,110,63,0.1)", padding: 16, marginBottom: 16, alignItems: "center" }}>
                <Text style={{ fontFamily: sans, fontSize: 12.5, color: "#b4541f", textAlign: "center" }}>{comboError}</Text>
              </View>
            ) : null}

            {comboState === "ready" ? (
              <View style={{ gap: 14 }}>
                {combos.map((combo, index) => (
                  <View
                    key={`${combo.combo_name}-${index}`}
                    style={{
                      borderRadius: RADIUS.xl,
                      backgroundColor: colors.background,
                      ...SOFT_SHADOW_SM,
                    }}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                        <Utensils size={12} color={colors.accent} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: colors.textPrimary }}>
                            {combo.combo_name}
                          </Text>
                          <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                            ${(combo.combo_total / Math.max(comboPeople, 1)).toFixed(2)} / person
                          </Text>
                        </View>
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 6 }}>
                        <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: colors.accent }}>
                          ${combo.combo_total.toFixed(2)}
                        </Text>
                        <Pressable
                          onPress={() => handleCopySplit(combo)}
                          style={{
                            borderRadius: RADIUS.pill,
                            backgroundColor: `${colors.accent}18`,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <Copy size={10} color={colors.accent} />
                          <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: colors.accent }}>
                            Copy split
                          </Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={{ padding: 14 }}>
                      {combo.items.map((item, itemIndex) => (
                        <View
                          key={`${item.dish}-${itemIndex}`}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                            paddingVertical: 4,
                            borderBottomWidth: itemIndex < combo.items.length - 1 ? 1 : 0,
                            borderBottomColor: colors.border,
                          }}
                        >
                          <Text style={{ fontFamily: sans, fontSize: 11.5, color: item.is_extra ? colors.accent : colors.textSecondary, flex: 1 }} numberOfLines={1}>
                            {item.is_extra ? "+ " : "· "}{(item.qty ?? 1) > 1 ? `${item.qty}× ` : ""}{item.dish}
                          </Text>
                          <Text style={{ fontFamily: sans, fontSize: 11.5, color: item.is_extra ? colors.accent : colors.textSecondary }}>
                            ${item.price * (item.qty ?? 1)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      <SignInPrompt
        visible={showSignInPrompt}
        onDismiss={() => setShowSignInPrompt(false)}
      />
    </View>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Slider from "@react-native-community/slider";
import * as ImagePicker from "expo-image-picker";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import {
  ArrowLeft,
  Car,
  Clock,
  Copy,
  Globe,
  Heart,
  MapPin,
  Phone,
  Share2,
  Sparkles,
  Star,
  TrendingUp,
  Upload,
  Utensils,
} from "lucide-react-native";
import { MapView, Marker } from "@/components/MapView";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useSubscription } from "@/context/SubscriptionContext";
import { generateRestaurantCombos, type MealOption } from "@/lib/ai-planner";
import * as Clipboard from "expo-clipboard";
import { isSaved as checkSaved, toggleSave } from "@/lib/favourites";
import {
  getRestaurantPopularity,
  occupancyColor,
  type RestaurantPopularity,
} from "@/lib/occupancy";
import {
  getRestaurantPhotos,
  uploadRestaurantPhoto,
  type RestaurantPhoto,
} from "@/lib/photos";
import { hasValidCoordinates } from "@/lib/location-config";
import { getRestaurantBySlug, type RestaurantDetail } from "@/lib/restaurants";
import {
  computeAvgRating,
  getMyReview,
  getReviews,
  submitReview,
  type UserReview,
  WRITE_REVIEW_GATE_ERROR,
} from "@/lib/reviews";
import { buildShareUrl, openShareSheet } from "@/lib/plans";
import { PaywallModal } from "@/components/PaywallModal";
import type { FeatureKey } from "@/lib/subscription-tiers";
import { SoftCard } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW, SOFT_SHADOW_SM } from "@/lib/design";

const HERO_H = 320;
const ITEMS_PER_PAGE = 20;
const FREE_MENU_PREVIEW_COUNT = 5;

function showNotice(title: string, message: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.alert(`${title}: ${message}`);
    return;
  }
  Alert.alert(title, message);
}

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

export default function RestaurantDetailScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { hasFeature } = useSubscription();
  const { width } = useWindowDimensions();
  const isSmall = width < 400;
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();

  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [comboBudget, setComboBudget] = useState(30);
  const [comboPeople, setComboPeople] = useState(2);
  const [comboState, setComboState] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [combos, setCombos] = useState<MealOption[]>([]);
  const [previousCombos, setPreviousCombos] = useState<MealOption[]>([]);
  const [comboError, setComboError] = useState("");
  const [menuPage, setMenuPage] = useState(0);
  const [selectedMenuItems, setSelectedMenuItems] = useState<string[]>([]);
  const [reviews, setReviews] = useState<UserReview[]>([]);
  const [myReview, setMyReview] = useState<UserReview | null>(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewBody, setReviewBody] = useState("");
  const [reviewFormVisible, setReviewFormVisible] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [popularity, setPopularity] = useState<RestaurantPopularity | null>(
    null,
  );
  const [photos, setPhotos] = useState<RestaurantPhoto[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadDishName, setUploadDishName] = useState("");
  const [uploadKind, setUploadKind] = useState<"ambiance" | "dish">("ambiance");
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallFeature, setPaywallFeature] =
    useState<FeatureKey>("unlimited_favourites");

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const heroParallax = useAnimatedStyle(() => ({
    transform: [
      { translateY: scrollY.value * 0.4 },
      { scale: scrollY.value < 0 ? 1 - scrollY.value / 380 : 1 },
    ],
  }));

  useEffect(() => {
    let mounted = true;

    async function load() {
      if (!slug) return;
      setLoading(true);

      try {
        const data = await getRestaurantBySlug(slug);
        if (!mounted) return;

        setRestaurant(data);
        setMenuPage(0);
        setSelectedMenuItems([]);
        setPreviousCombos([]);
        setCombos([]);
        setComboState("idle");

        if (!data) return;

        const [savedState, reviewRows, myReviewRow, popularityRow, photoRows] =
          await Promise.all([
            checkSaved(data.slug),
            getReviews(data.id),
            getMyReview(data.id),
            getRestaurantPopularity(data.id).catch(() => null),
            getRestaurantPhotos(data.id).catch(() => []),
          ]);

        if (!mounted) return;

        setSaved(savedState);
        setReviews(reviewRows);
        setMyReview(myReviewRow);
        setReviewRating(myReviewRow?.rating ?? 0);
        setReviewBody(myReviewRow?.body ?? "");
        setPopularity(popularityRow);
        setPhotos(photoRows);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, [slug]);

  const primaryPhone =
    restaurant?.locations.find((location) => location.phone)?.phone ?? null;
  const primaryMapsLink =
    restaurant?.locations.find((location) => location.googleMapsLink)
      ?.googleMapsLink ?? null;

  const galleryImages = useMemo(() => {
    if (!restaurant) return [];

    const approvedHero = photos
      .filter((photo) => photo.kind === "hero")
      .map((photo) => photo.image_url);
    const approvedAmbiance = photos
      .filter((photo) => photo.kind === "ambiance")
      .map((photo) => photo.image_url);
    const approvedDish = photos
      .filter((photo) => photo.kind === "dish")
      .map((photo) => photo.image_url);

    return Array.from(
      new Set(
        [
          ...approvedHero,
          ...approvedAmbiance,
          restaurant.image,
          ...restaurant.images,
          ...approvedDish,
        ].filter(Boolean),
      ),
    ).slice(0, 8);
  }, [photos, restaurant]);

  const dishPhotoByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const photo of photos) {
      if (photo.kind === "dish" && photo.menu_item_name) {
        map.set(photo.menu_item_name.trim().toLowerCase(), photo.image_url);
      }
    }
    return map;
  }, [photos]);

  const timelineBars = useMemo(() => {
    return (popularity?.hours ?? []).filter(
      (entry) => entry.hour >= 9 && entry.hour <= 22 && entry.hour % 2 === 1,
    );
  }, [popularity]);

  const menuGated = !hasFeature("restaurant_menu");

  const handleToggleSave = useCallback(async () => {
    if (!restaurant) return;
    const next = await toggleSave(restaurant.slug, restaurant.name);
    if (next === "quota_exceeded") {
      setPaywallFeature("unlimited_favourites");
      setPaywallVisible(true);
    } else {
      setSaved(next);
    }
  }, [restaurant]);

  async function fetchCombos() {
    if (!restaurant) return;
    setComboState("loading");
    setCombos([]);
    setComboError("");

    try {
      const results = await generateRestaurantCombos(
        restaurant.name,
        comboBudget,
        comboPeople,
        selectedMenuItems,
        previousCombos,
      );
      setPreviousCombos((prev) => [...prev, ...results]);
      setCombos(results);
      setComboState("ready");
    } catch (err: any) {
      setComboError(err?.message ?? "Failed to generate combos.");
      setComboState("error");
    }
  }

  async function handleShareRestaurant() {
    if (!restaurant) return;
    const url = buildShareUrl(`/restaurant/${restaurant.slug}`);
    await openShareSheet(restaurant.name, url);
  }

  async function handleCopySplit(combo: MealOption) {
    if (!restaurant) return;
    await Clipboard.setStringAsync(buildSplitCopyText(restaurant.name, combo, comboPeople));
    showNotice(
      "Split copied",
      `Copied ${combo.combo_name} for ${comboPeople} people.`,
    );
  }

  async function handleUploadPhoto() {
    if (!restaurant) return;
    if (!user) {
      showNotice(
        "Sign in required",
        "Sign in from settings to upload visit photos.",
      );
      router.push("/settings");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.length) return;

    setUploadingPhoto(true);
    try {
      await uploadRestaurantPhoto({
        restaurantId: restaurant.id,
        uri: result.assets[0].uri,
        mimeType: result.assets[0].mimeType,
        caption: uploadCaption,
        kind: uploadKind,
        menuItemName: uploadKind === "dish" ? uploadDishName : undefined,
      });

      setUploadCaption("");
      setUploadDishName("");
      setUploadKind("ambiance");

      const freshPhotos = await getRestaurantPhotos(restaurant.id).catch(
        () => photos,
      );
      setPhotos(freshPhotos);
      showNotice(
        "Photo submitted",
        "Thanks. Your photo is waiting for moderation before it appears publicly.",
      );
    } catch (err: any) {
      showNotice("Upload failed", err?.message ?? "Failed to upload photo.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  // ── Soft editorial section header ──
  const Section = ({ title, right }: { title: string; right?: string }) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <Text style={{ fontFamily: serif, fontSize: 21, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.3 }}>
        {title}
      </Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      {right ? (
        <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>{right}</Text>
      ) : null}
    </View>
  );

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontFamily: serif, fontSize: 24, fontStyle: "italic", color: colors.textPrimary, marginBottom: 18 }}>
          We Outside
        </Text>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 12 }}>
          Setting the table…
        </Text>
      </View>
    );
  }

  if (!restaurant) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 32,
        }}
      >
        <SoftCard fill={colors.surface} contentStyle={{ padding: 32, alignItems: "center", width: "100%" }}>
          <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary }}>
            Not found
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 8, textAlign: "center" }}>
            We couldn't find this place.
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={{
              backgroundColor: colors.accent,
              borderRadius: RADIUS.soft,
              paddingHorizontal: 24,
              paddingVertical: 13,
              marginTop: 18,
            }}
          >
            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
              Go back
            </Text>
          </Pressable>
        </SoftCard>
      </View>
    );
  }

  const contentPaddingBottom = primaryPhone || primaryMapsLink ? 160 : 100;
  const hasMapCoordinates = hasValidCoordinates(restaurant.lat, restaurant.lng);
  const mapCoordinate = hasMapCoordinates
    ? {
        latitude: restaurant.lat as number,
        longitude: restaurant.lng as number,
      }
    : null;

  const circleBtn = {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };

  return (
    <>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Animated.ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: contentPaddingBottom }}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[{ height: HERO_H, position: "relative", overflow: "hidden" }, heroParallax]}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(event) => {
                const nextIndex = Math.round(
                  event.nativeEvent.contentOffset.x / Math.max(width, 1),
                );
                setGalleryIndex(nextIndex);
              }}
            >
              {(galleryImages.length ? galleryImages : [restaurant.image]).map(
                (imageUrl, index) => (
                  <Image
                    key={`${imageUrl}-${index}`}
                    source={{ uri: imageUrl }}
                    style={{ width, height: HERO_H }}
                    contentFit="cover"
                  />
                ),
              )}
            </ScrollView>

            {/* Soft scrim: darken top (for controls) + bottom (for title) */}
            <LinearGradient
              pointerEvents="none"
              colors={["rgba(20,15,10,0.45)", "rgba(20,15,10,0.0)", "rgba(20,15,10,0.2)", "rgba(20,15,10,0.85)"] as [string, string, ...string[]]}
              locations={[0, 0.3, 0.62, 1]}
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            />

            <View
              style={{
                position: "absolute",
                top: 48,
                left: 16,
                right: 16,
                flexDirection: "row",
                justifyContent: "space-between",
              }}
            >
              <Pressable
                onPress={() => router.back()}
                style={{ ...circleBtn, backgroundColor: "rgba(20,15,10,0.5)" }}
              >
                <ArrowLeft size={20} color="#FFFFFF" />
              </Pressable>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  onPress={handleToggleSave}
                  style={{ ...circleBtn, backgroundColor: saved ? colors.accent : "rgba(20,15,10,0.5)" }}
                >
                  <Heart
                    size={19}
                    color="#FFFFFF"
                    fill={saved ? "#FFFFFF" : "transparent"}
                  />
                </Pressable>
                <Pressable
                  onPress={handleShareRestaurant}
                  style={{ ...circleBtn, backgroundColor: "rgba(20,15,10,0.5)" }}
                >
                  <Share2 size={18} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>

            <View style={{ position: "absolute", left: 20, right: 20, bottom: 18 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                {restaurant.vibes.slice(0, 3).map((vibeTag, index) => (
                  <View
                    key={`${vibeTag}-${index}`}
                    style={{
                      backgroundColor: "rgba(251,250,245,0.92)",
                      borderRadius: RADIUS.pill,
                      paddingHorizontal: 11,
                      paddingVertical: 5,
                    }}
                  >
                    <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "600", color: colors.textPrimary }}>
                      {vibeTag}
                    </Text>
                  </View>
                ))}
                {popularity?.currentBusyness != null ? (
                  <View
                    style={{
                      backgroundColor: occupancyColor(popularity.currentLevel),
                      borderRadius: RADIUS.pill,
                      paddingHorizontal: 11,
                      paddingVertical: 5,
                    }}
                  >
                    <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: "#1a120b" }}>
                      {popularity.currentLabel}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "600", color: "#FFFFFF", letterSpacing: -0.5 }} numberOfLines={2}>
                {restaurant.name}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                <MapPin size={12} color="rgba(255,255,255,0.85)" />
                <Text style={{ fontFamily: sans, fontSize: 12, color: "rgba(255,255,255,0.85)", flex: 1 }} numberOfLines={1}>
                  {restaurant.location}
                </Text>
              </View>

              <View style={{ flexDirection: "row", gap: 6, marginTop: 12 }}>
                {(galleryImages.length ? galleryImages : [restaurant.image]).map(
                  (_, index) => (
                    <View
                      key={index}
                      style={{
                        width: index === galleryIndex ? 20 : 7,
                        height: 7,
                        borderRadius: 999,
                        backgroundColor:
                          index === galleryIndex ? "#FFFFFF" : "rgba(255,255,255,0.45)",
                      }}
                    />
                  ),
                )}
              </View>
            </View>
          </Animated.View>

          <View style={{ width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 20, paddingTop: 20 }}>
            {/* Stat chips */}
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: colors.surface, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 9, ...SOFT_SHADOW_SM }}>
                <Star size={13} color={colors.accent} fill={colors.accent} />
                <Text style={{ fontFamily: sans, fontSize: 13.5, fontWeight: "700", color: colors.textPrimary }}>
                  {restaurant.rating.toFixed(1)}
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                  {restaurant.reviews}
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: colors.surface, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 9, ...SOFT_SHADOW_SM }}>
                <Text style={{ fontFamily: sans, fontSize: 13.5, fontWeight: "700", color: colors.accent }}>
                  {restaurant.priceLevel}
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                  ~${restaurant.costPerPerson}/pp
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: colors.surface, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 9, ...SOFT_SHADOW_SM }}>
                <Car size={13} color={colors.accent} />
                <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>
                  Taxi ~${restaurant.estimatedTaxi}
                </Text>
              </View>
              {popularity?.bestTimeLabel ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: colors.surface, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 9, ...SOFT_SHADOW_SM }}>
                  <TrendingUp size={13} color={colors.accent} />
                  <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary }}>
                    Best: {popularity.bestTimeLabel}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 22 }}>
              <Clock size={13} color={colors.accent} />
              <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }}>
                {restaurant.openHours}
              </Text>
            </View>

            {/* Live Pulse */}
            <SoftCard fill={colors.surface} contentStyle={{ padding: 18, marginBottom: 24 }}>
              <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary, marginBottom: 12 }}>
                Live pulse
              </Text>

              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, letterSpacing: 0.5, textTransform: "uppercase" }}>
                    Busy now
                  </Text>
                  <Text style={{ fontFamily: serif, fontSize: 19, fontWeight: "700", color: occupancyColor(popularity?.currentLevel ?? "unknown"), marginTop: 6 }}>
                    {popularity?.currentLabel ?? "Pending"}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, letterSpacing: 0.5, textTransform: "uppercase" }}>
                    Best time to go
                  </Text>
                  <Text style={{ fontFamily: serif, fontSize: 19, fontWeight: "700", color: colors.textPrimary, marginTop: 6 }}>
                    {popularity?.isLimitedPreview
                      ? "Vibe Pass+"
                      : popularity?.bestTimeLabel ?? "TBD"}
                  </Text>
                </View>
              </View>

              <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, marginBottom: 12 }}>
                {popularity?.source === "reported"
                  ? "Self-reported live pulse"
                  : "Estimated from typical traffic patterns"}
              </Text>

              {popularity?.isLimitedPreview ? (
                <Pressable
                  onPress={() => {
                    setPaywallFeature("live_pulse_full");
                    setPaywallVisible(true);
                  }}
                  style={{ backgroundColor: colors.background, borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border, padding: 14 }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "700", color: colors.textPrimary, marginBottom: 6 }}>
                    Full live pulse is a Vibe Pass perk
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 11.5, color: colors.textSecondary, lineHeight: 17 }}>
                    Explorer shows busy-now only. Upgrade to unlock hourly pulse charts and best-time recommendations.
                  </Text>
                </Pressable>
              ) : timelineBars.length > 0 ? (
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 8 }}>
                  {timelineBars.map((entry) => (
                    <View key={entry.hour} style={{ flex: 1, alignItems: "center" }}>
                      <View style={{ width: "100%", height: 84, borderRadius: 8, backgroundColor: colors.background, justifyContent: "flex-end", overflow: "hidden" }}>
                        <View
                          style={{
                            height: `${entry.busynessPct}%`,
                            borderRadius: 8,
                            backgroundColor:
                              entry.source === "reported"
                                ? occupancyColor(
                                    entry.busynessPct >= 75
                                      ? "packed"
                                      : entry.busynessPct >= 50
                                        ? "busy"
                                        : entry.busynessPct >= 25
                                          ? "steady"
                                          : "quiet",
                                  )
                                : colors.accent,
                          }}
                        />
                      </View>
                      <Text style={{ fontFamily: sans, fontSize: 9, color: colors.textSecondary, marginTop: 6 }}>
                        {entry.hour}:00
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </SoftCard>

            {/* Map */}
            {mapCoordinate ? (
              <View style={{ borderRadius: RADIUS.xl, height: 180, marginBottom: 24, overflow: "hidden", ...SOFT_SHADOW }}>
                <MapView
                  style={{ flex: 1 }}
                  initialRegion={{
                    latitude: mapCoordinate.latitude,
                    longitude: mapCoordinate.longitude,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                  }}
                  scrollEnabled={false}
                  zoomEnabled={false}
                >
                  <Marker coordinate={mapCoordinate} title={restaurant.name} />
                </MapView>
              </View>
            ) : (
              <SoftCard fill={colors.surface} contentStyle={{ padding: 16, marginBottom: 24 }}>
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, letterSpacing: 0.5, textTransform: "uppercase" }}>
                  Location map
                </Text>
                <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: colors.textPrimary, marginTop: 8 }}>
                  Coordinates unavailable
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, lineHeight: 19, marginTop: 8 }}>
                  This venue doesn't have verified map coordinates yet. Use the listed address or the Maps button below when available.
                </Text>
              </SoftCard>
            )}

            {/* Menu */}
            <View style={{ marginBottom: 24 }}>
              <Section title="Menu" right={`${restaurant.menu.length} items`} />

              {(menuGated
                ? restaurant.menu.slice(0, FREE_MENU_PREVIEW_COUNT)
                : restaurant.menu.slice(
                    menuPage * ITEMS_PER_PAGE,
                    (menuPage + 1) * ITEMS_PER_PAGE,
                  )
              ).map((item, index) => {
                  const isSelected = selectedMenuItems.includes(item.name);

                  return (
                    <Pressable
                      key={`${item.name}-${index}`}
                      onPress={() => {
                        if (isSelected) {
                          setSelectedMenuItems((prev) =>
                            prev.filter((name) => name !== item.name),
                          );
                        } else {
                          setSelectedMenuItems((prev) => [...prev, item.name]);
                        }
                      }}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "stretch",
                        gap: 12,
                        paddingVertical: 12,
                        paddingHorizontal: 12,
                        borderRadius: RADIUS.soft,
                        marginBottom: 6,
                        backgroundColor: isSelected ? "rgba(201,110,63,0.1)" : "transparent",
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <View
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: 5,
                              borderWidth: 1.5,
                              borderColor: isSelected ? colors.accent : colors.border,
                              backgroundColor: isSelected ? colors.accent : "transparent",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            {isSelected ? (
                              <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "700" }}>✓</Text>
                            ) : null}
                          </View>
                          <Text style={{ fontFamily: sans, fontSize: 14, color: colors.textPrimary, fontWeight: "600", flex: 1 }} numberOfLines={1}>
                            {item.name}
                          </Text>
                        </View>
                        {item.description ? (
                          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 5, marginLeft: 24, lineHeight: 17 }}>
                            {item.description}
                          </Text>
                        ) : null}
                      </View>
                      {item.price > 0 ? (
                        <Text style={{ fontFamily: serif, fontSize: 14, fontWeight: "700", color: colors.textPrimary }}>
                          ${item.price.toFixed(2)}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}

              {menuGated && restaurant.menu.length > FREE_MENU_PREVIEW_COUNT ? (
                <Pressable
                  onPress={() => {
                    setPaywallFeature("restaurant_menu");
                    setPaywallVisible(true);
                  }}
                  style={{
                    backgroundColor: colors.surface,
                    borderRadius: RADIUS.soft,
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 14,
                    marginTop: 10,
                  }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "700", color: colors.textPrimary, marginBottom: 6 }}>
                    Full menu is a Weekly Pass perk
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 11.5, color: colors.textSecondary, lineHeight: 17 }}>
                    Explorer shows {FREE_MENU_PREVIEW_COUNT} of {restaurant.menu.length} items. Upgrade to see the full menu.
                  </Text>
                </Pressable>
              ) : null}

              {!menuGated && restaurant.menu.length > ITEMS_PER_PAGE ? (
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
                  <Pressable
                    onPress={() => setMenuPage((page) => Math.max(0, page - 1))}
                    disabled={menuPage === 0}
                    style={{ borderRadius: RADIUS.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18, paddingVertical: 9, opacity: menuPage === 0 ? 0.35 : 1 }}
                  >
                    <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textPrimary }}>
                      Prev
                    </Text>
                  </Pressable>
                  <Text style={{ fontFamily: sans, fontSize: 11.5, color: colors.textSecondary }}>
                    Page {menuPage + 1} of {Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE)}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setMenuPage((page) =>
                        Math.min(
                          Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE) - 1,
                          page + 1,
                        ),
                      )
                    }
                    disabled={
                      menuPage >=
                      Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE) - 1
                    }
                    style={{
                      borderRadius: RADIUS.pill,
                      backgroundColor: colors.accent,
                      paddingHorizontal: 18,
                      paddingVertical: 9,
                      opacity:
                        menuPage >= Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE) - 1 ? 0.35 : 1,
                    }}
                  >
                    <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                      Next
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* Contact */}
            {restaurant.locations.length > 0 ? (
              <View style={{ marginBottom: 24 }}>
                <Section title="Contact" />

                {restaurant.locations.map((location, index) => (
                  <SoftCard key={`${location.title}-${index}`} fill={colors.surface} contentStyle={{ padding: 16, marginBottom: 10 }}>
                    <Text style={{ fontFamily: serif, fontSize: 15, fontWeight: "600", color: colors.textPrimary, marginBottom: 8 }}>
                      {location.title}
                    </Text>
                    {location.address ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 5 }}>
                        <MapPin size={12} color={colors.accent} />
                        <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, flex: 1 }}>
                          {location.address}
                        </Text>
                      </View>
                    ) : null}
                    {location.phone ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 5 }}>
                        <Phone size={12} color={colors.accent} />
                        <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }}>
                          {location.phone}
                        </Text>
                      </View>
                    ) : null}
                    {location.website ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Globe size={12} color={colors.accent} />
                        <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.accent }} numberOfLines={1}>
                          {location.website}
                        </Text>
                      </View>
                    ) : null}
                  </SoftCard>
                ))}
              </View>
            ) : null}

            {/* Meal Combos */}
            <View style={{ marginBottom: 40 }}>
              <Section title="Meal combos" />

              {selectedMenuItems.length > 0 ? (
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textPrimary }}>
                    {selectedMenuItems.length} item(s) preselected
                  </Text>
                  <Pressable onPress={() => setSelectedMenuItems([])}>
                    <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.accent, textDecorationLine: "underline" }}>
                      Clear
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              <SoftCard fill={colors.surface} contentStyle={{ padding: 18, marginBottom: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, fontWeight: "500" }}>
                    Budget
                  </Text>
                  <Text style={{ fontFamily: serif, fontSize: 24, fontWeight: "700", color: colors.textPrimary }}>
                    ${comboBudget}
                  </Text>
                </View>
                <Slider
                  minimumValue={5}
                  maximumValue={150}
                  step={5}
                  value={comboBudget}
                  onValueChange={(value: number) => setComboBudget(Math.round(value))}
                  minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.accent}
                />
              </SoftCard>

              <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
                {([1, 2, 3] as const).map((count) => {
                  const active = comboPeople === count;
                  return (
                    <Pressable
                      key={count}
                      onPress={() => setComboPeople(count)}
                      style={{
                        flex: 1,
                        paddingVertical: 12,
                        alignItems: "center",
                        borderRadius: RADIUS.soft,
                        borderWidth: active ? 0 : 1,
                        borderColor: colors.border,
                        backgroundColor: active ? colors.accent : colors.surface,
                      }}
                    >
                      <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "600", color: active ? "#FFFFFF" : colors.textSecondary }}>
                        {count === 1 ? "Solo" : count === 2 ? "Duo" : "Crew"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={fetchCombos}
                disabled={comboState === "loading"}
                style={{
                  borderRadius: RADIUS.xl,
                  backgroundColor: colors.accent,
                  paddingVertical: 16,
                  alignItems: "center",
                  flexDirection: "row",
                  justifyContent: "center",
                  gap: 9,
                  ...SOFT_SHADOW,
                  shadowColor: colors.accent,
                  shadowOpacity: 0.4,
                  opacity: comboState === "loading" ? 0.6 : 1,
                }}
              >
                {comboState === "loading" ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Sparkles size={16} color="#FFFFFF" />
                )}
                <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: "#FFFFFF" }}>
                  {comboState === "loading" ? "Generating…" : "Get combos"}
                </Text>
              </Pressable>

              {comboState === "error" ? (
                <View style={{ borderRadius: RADIUS.soft, backgroundColor: "rgba(201,110,63,0.1)", padding: 16, marginTop: 10 }}>
                  <Text style={{ fontFamily: sans, fontSize: 12.5, color: "#b4541f", textAlign: "center" }}>
                    {comboError}
                  </Text>
                </View>
              ) : null}

              {comboState === "ready"
                ? combos.map((combo, index) => (
                    <SoftCard key={`${combo.combo_name}-${index}`} fill={colors.surface} contentStyle={{ marginTop: 14, overflow: "hidden" }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 9, flex: 1 }}>
                          <Utensils size={14} color={colors.accent} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: serif, fontSize: 15, fontWeight: "600", color: colors.textPrimary }} numberOfLines={1}>
                              {combo.combo_name}
                            </Text>
                            <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                              ${(combo.combo_total / Math.max(comboPeople, 1)).toFixed(2)} per person
                            </Text>
                          </View>
                        </View>
                        <View style={{ alignItems: "flex-end", gap: 6 }}>
                          <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "700", color: colors.accent }}>
                            ${combo.combo_total.toFixed(2)}
                          </Text>
                          <Pressable
                            onPress={() => handleCopySplit(combo)}
                            style={{ borderRadius: RADIUS.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 5 }}
                          >
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                              <Copy size={10} color={colors.textSecondary} />
                              <Text style={{ fontFamily: sans, fontSize: 10, color: colors.textSecondary }}>
                                Copy split
                              </Text>
                            </View>
                          </Pressable>
                        </View>
                      </View>

                      {combo.items.map((item, itemIndex) => (
                        <View
                          key={`${item.dish}-${itemIndex}`}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                            paddingHorizontal: 14,
                            paddingVertical: 9,
                            borderBottomWidth: itemIndex < combo.items.length - 1 ? 1 : 0,
                            borderBottomColor: colors.border,
                          }}
                        >
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flex: 1 }}>
                            {item.is_extra ? (
                              <Text style={{ fontFamily: sans, fontSize: 9, fontWeight: "700", color: colors.textSecondary, backgroundColor: colors.background, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 }}>
                                ADD
                              </Text>
                            ) : null}
                            <Text style={{ fontFamily: sans, fontSize: 13, color: item.is_extra ? colors.textSecondary : colors.textPrimary, flex: 1 }} numberOfLines={1}>
                              {item.dish}
                            </Text>
                          </View>
                          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginLeft: 8 }}>
                            ${item.price.toFixed(2)}
                          </Text>
                        </View>
                      ))}
                    </SoftCard>
                  ))
                : null}
            </View>

            {/* Reviews */}
            <View style={{ marginBottom: 40 }}>
              <Section
                title="Reviews"
                right={
                  reviews.length === 0
                    ? "No reviews yet"
                    : `★ ${computeAvgRating(reviews)} (${reviews.length})`
                }
              />

              {user ? (
                <View style={{ marginBottom: 16 }}>
                  {!reviewFormVisible && !myReview ? (
                    <Pressable
                      onPress={() => setReviewFormVisible(true)}
                      style={{ borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border, paddingVertical: 14, alignItems: "center" }}
                    >
                      <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: colors.accent }}>
                        + Write a review
                      </Text>
                    </Pressable>
                  ) : (
                    <SoftCard fill={colors.surface} contentStyle={{ padding: 16, gap: 12 }}>
                      <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, letterSpacing: 0.5, textTransform: "uppercase" }}>
                        Your rating
                      </Text>
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Pressable key={star} onPress={() => setReviewRating(star)} style={{ padding: 4 }}>
                            <Text style={{ fontSize: 26, opacity: star <= reviewRating ? 1 : 0.25 }}>
                              ★
                            </Text>
                          </Pressable>
                        ))}
                      </View>

                      <TextInput
                        placeholder="Tell others what you thought…"
                        placeholderTextColor={colors.textSecondary}
                        value={reviewBody}
                        onChangeText={setReviewBody}
                        multiline
                        numberOfLines={3}
                        style={{
                          fontFamily: sans,
                          fontSize: 13,
                          color: colors.textPrimary,
                          borderRadius: RADIUS.soft,
                          borderWidth: 1,
                          borderColor: colors.border,
                          backgroundColor: colors.background,
                          padding: 12,
                          minHeight: 76,
                          textAlignVertical: "top",
                        }}
                      />

                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <Pressable
                          onPress={async () => {
                            if (reviewRating === 0) return;
                            setReviewSubmitting(true);
                            try {
                              const savedReview = await submitReview(
                                restaurant.id,
                                reviewRating,
                                reviewBody,
                              );
                              setMyReview(savedReview);
                              setReviewFormVisible(false);
                              const freshReviews = await getReviews(restaurant.id);
                              setReviews(freshReviews);
                            } catch (error: any) {
                              if (error?.message === WRITE_REVIEW_GATE_ERROR) {
                                setPaywallFeature("write_reviews");
                                setPaywallVisible(true);
                              } else {
                                showNotice(
                                  "Review unavailable",
                                  error?.message ?? "Could not submit your review right now.",
                                );
                              }
                            } finally {
                              setReviewSubmitting(false);
                            }
                          }}
                          disabled={reviewRating === 0 || reviewSubmitting}
                          style={({ pressed }) => ({
                            flex: 1,
                            paddingVertical: 13,
                            alignItems: "center",
                            borderRadius: RADIUS.soft,
                            backgroundColor: colors.accent,
                            opacity: reviewRating === 0 || reviewSubmitting || pressed ? 0.6 : 1,
                          })}
                        >
                          {reviewSubmitting ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                              {myReview ? "Update" : "Submit"}
                            </Text>
                          )}
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setReviewFormVisible(false);
                            if (myReview) {
                              setReviewRating(myReview.rating);
                              setReviewBody(myReview.body ?? "");
                            }
                          }}
                          style={{ flex: 1, paddingVertical: 13, alignItems: "center", borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border }}
                        >
                          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary }}>
                            Cancel
                          </Text>
                        </Pressable>
                      </View>
                    </SoftCard>
                  )}

                  {myReview && !reviewFormVisible ? (
                    <SoftCard fill={colors.surface} contentStyle={{ padding: 14, marginTop: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                          Your review
                        </Text>
                        <Text style={{ fontSize: 15, color: colors.accent, marginTop: 4 }}>
                          {"★".repeat(myReview.rating)}
                          <Text style={{ color: colors.border }}>{"★".repeat(5 - myReview.rating)}</Text>
                        </Text>
                        {myReview.body ? (
                          <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, marginTop: 4 }}>
                            {myReview.body}
                          </Text>
                        ) : null}
                      </View>
                      <Pressable onPress={() => setReviewFormVisible(true)}>
                        <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.accent, textDecorationLine: "underline" }}>
                          Edit
                        </Text>
                      </Pressable>
                    </SoftCard>
                  ) : null}
                </View>
              ) : (
                <Pressable
                  onPress={() => router.push("/settings")}
                  style={{ borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border, padding: 16, alignItems: "center", marginBottom: 16 }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center" }}>
                    Sign in to leave a review
                  </Text>
                </Pressable>
              )}

              {reviews
                .filter((review) => review.id !== myReview?.id)
                .slice(0, 5)
                .map((review) => (
                  <SoftCard key={review.id} fill={colors.surface} contentStyle={{ padding: 14, marginBottom: 8 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <Text style={{ fontSize: 14, color: colors.accent }}>
                        {"★".repeat(review.rating)}
                        <Text style={{ color: colors.border }}>{"★".repeat(5 - review.rating)}</Text>
                      </Text>
                      <Text style={{ fontFamily: sans, fontSize: 10.5, color: colors.textSecondary }}>
                        {new Date(review.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </Text>
                    </View>
                    {review.body ? (
                      <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, lineHeight: 19 }}>
                        {review.body}
                      </Text>
                    ) : (
                      <Text style={{ fontFamily: sans, fontSize: 12, color: colors.border, fontStyle: "italic" }}>
                        No comment left.
                      </Text>
                    )}
                  </SoftCard>
                ))}
            </View>
          </View>
        </Animated.ScrollView>

        {primaryPhone || primaryMapsLink ? (
          <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "center" }}>
            <View
              style={{
                width: "100%",
                maxWidth: 640,
                backgroundColor: colors.surface,
                borderTopWidth: 1,
                borderTopColor: colors.border,
                flexDirection: "row",
                padding: 14,
                paddingBottom: 22,
                gap: 10,
                ...SOFT_SHADOW,
                shadowOffset: { width: 0, height: -6 },
              }}
            >
              {primaryPhone ? (
                <Pressable
                  onPress={() => Linking.openURL(`tel:${primaryPhone}`)}
                  style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: isSmall ? 5 : 8,
                    paddingVertical: isSmall ? 13 : 15,
                    borderRadius: RADIUS.soft,
                    backgroundColor: colors.accent,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Phone size={isSmall ? 15 : 17} color="#FFFFFF" />
                  <Text style={{ fontFamily: sans, fontSize: isSmall ? 12 : 14, fontWeight: "700", color: "#FFFFFF" }}>
                    Call or book
                  </Text>
                </Pressable>
              ) : null}

              {primaryMapsLink ? (
                <Pressable
                  onPress={() => Linking.openURL(primaryMapsLink)}
                  style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: isSmall ? 5 : 8,
                    paddingVertical: isSmall ? 13 : 15,
                    borderRadius: RADIUS.soft,
                    borderWidth: primaryPhone ? 1 : 0,
                    borderColor: colors.border,
                    backgroundColor: primaryPhone ? colors.background : colors.accent,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <MapPin size={isSmall ? 15 : 17} color={primaryPhone ? colors.accent : "#FFFFFF"} />
                  <Text style={{ fontFamily: sans, fontSize: isSmall ? 12 : 14, fontWeight: "700", color: primaryPhone ? colors.textPrimary : "#FFFFFF" }}>
                    View maps
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
      <PaywallModal
        visible={paywallVisible}
        feature={paywallFeature}
        onDismiss={() => setPaywallVisible(false)}
      />
    </>
  );
}

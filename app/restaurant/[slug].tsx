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
import { generateRestaurantCombos, type MealOption } from "@/lib/ai-planner";
import { copyText } from "@/lib/clipboard";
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
import { ExtrudedText, ScanlineOverlay } from "@/components/ui";
import { DEPTH } from "@/lib/design";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});
const HERO_H = 320;
const ITEMS_PER_PAGE = 20;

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
    await copyText(buildSplitCopyText(restaurant.name, combo, comboPeople));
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
        <View style={{ marginBottom: 22 }}>
          <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={24} depth={3} step={1.5}>
            WE OUTSIDE
          </ExtrudedText>
        </View>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text
          style={{
            fontFamily: mono,
            fontSize: 11,
            color: colors.textSecondary,
            marginTop: 12,
            letterSpacing: 2,
          }}
        >
          LOADING...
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
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.textPrimary,
            padding: 32,
            alignItems: "center",
            width: "100%",
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 18,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            NOT FOUND_
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: colors.textSecondary,
              marginTop: 8,
              textAlign: "center",
            }}
          >
            This restaurant couldn't be found.
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={{
              borderWidth: 1,
              borderColor: colors.textPrimary,
              backgroundColor: colors.textPrimary,
              paddingHorizontal: 24,
              paddingVertical: 10,
              marginTop: 16,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                fontWeight: "900",
                color: colors.background,
                letterSpacing: 2,
              }}
            >
              GO BACK
            </Text>
          </Pressable>
        </View>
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

  return (
    <>
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: contentPaddingBottom }}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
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

          <ScanlineOverlay opacity={0.06} />

          {/* Cinematic scrim: darken top (for controls) + bottom (for tags) */}
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(0,0,0,0.55)", "rgba(0,0,0,0.05)", "rgba(0,0,0,0.1)", colors.background] as [string, string, ...string[]]}
            locations={[0, 0.28, 0.7, 1]}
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
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: "rgba(0,0,0,0.7)",
                padding: 8,
              }}
            >
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>

            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={handleToggleSave}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  backgroundColor: saved
                    ? colors.textPrimary
                    : "rgba(0,0,0,0.7)",
                  padding: 8,
                }}
              >
                <Heart
                  size={20}
                  color={saved ? colors.background : colors.textPrimary}
                  fill={saved ? colors.background : "transparent"}
                />
              </Pressable>
              <Pressable
                onPress={handleShareRestaurant}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  backgroundColor: "rgba(0,0,0,0.7)",
                  padding: 8,
                }}
              >
                <Share2 size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          <View
            style={{ position: "absolute", left: 16, right: 16, bottom: 16 }}
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {restaurant.vibes.slice(0, 3).map((vibeTag, index) => (
                <View
                  key={`${vibeTag}-${index}`}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    backgroundColor: colors.textPrimary,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      fontWeight: "900",
                      color: colors.background,
                      textTransform: "uppercase",
                      letterSpacing: 2,
                    }}
                  >
                    {vibeTag}
                  </Text>
                </View>
              ))}
              {popularity?.currentBusyness != null ? (
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: occupancyColor(popularity.currentLevel),
                    backgroundColor: occupancyColor(popularity.currentLevel),
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      fontWeight: "900",
                      color: "#0a0a0a",
                      textTransform: "uppercase",
                      letterSpacing: 2,
                    }}
                  >
                    {popularity.currentLabel}
                  </Text>
                </View>
              ) : null}
            </View>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "center",
                gap: 6,
                marginTop: 14,
              }}
            >
              {(galleryImages.length ? galleryImages : [restaurant.image]).map(
                (_, index) => (
                  <View
                    key={index}
                    style={{
                      width: index === galleryIndex ? 18 : 8,
                      height: 8,
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      backgroundColor:
                        index === galleryIndex
                          ? colors.textPrimary
                          : "transparent",
                    }}
                  />
                ),
              )}
            </View>
          </View>
        </Animated.View>

        <View style={{ width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 16, paddingTop: 20 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 25,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: -1,
            }}
          >
            {restaurant.name}
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginTop: 8,
            }}
          >
            <MapPin size={12} color={colors.textPrimary} />
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
                flex: 1,
              }}
              numberOfLines={1}
            >
              {restaurant.location}
            </Text>
          </View>

          <View
            style={{
              height: 1,
              backgroundColor: colors.textPrimary,
              marginVertical: 16,
            }}
          />

          <View
            style={{
              flexDirection: "row",
              gap: 8,
              marginBottom: 16,
              flexWrap: "wrap",
            }}
          >
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 12,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Star size={12} color={colors.textPrimary} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                }}
              >
                {restaurant.rating.toFixed(1)}
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                }}
              >
                {restaurant.reviews}
              </Text>
            </View>
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 12,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                }}
              >
                {restaurant.priceLevel}
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                }}
              >
                ~${restaurant.costPerPerson}/PP
              </Text>
            </View>
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 12,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Car size={12} color={colors.textPrimary} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  color: colors.textSecondary,
                }}
              >
                TAXI ~${restaurant.estimatedTaxi}
              </Text>
            </View>
            {popularity?.bestTimeLabel ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <TrendingUp size={12} color={colors.textPrimary} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 9,
                    color: colors.textSecondary,
                  }}
                >
                  BEST TIME: {popularity.bestTimeLabel}
                </Text>
              </View>
            ) : null}
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginBottom: 20,
            }}
          >
            <Clock size={12} color={colors.textPrimary} />
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
              }}
            >
              {restaurant.openHours}
            </Text>
          </View>

          <View
            style={{
              marginBottom: 24,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              padding: 16,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginBottom: 10,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  letterSpacing: 2,
                }}
              >
                [01]
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                }}
              >
                Live Pulse
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 14,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    letterSpacing: 2,
                  }}
                >
                  BUSY NOW
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 18,
                    fontWeight: "900",
                    color: occupancyColor(
                      popularity?.currentLevel ?? "unknown",
                    ),
                    marginTop: 6,
                  }}
                >
                  {popularity?.currentLabel ?? "Live pulse pending"}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    letterSpacing: 2,
                  }}
                >
                  BEST TIME TO GO
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 18,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    marginTop: 6,
                  }}
                >
                  {popularity?.isLimitedPreview
                    ? "VIBE PASS+"
                    : popularity?.bestTimeLabel ?? "TBD"}
                </Text>
              </View>
            </View>

            <Text
              style={{
                fontFamily: mono,
                fontSize: 9,
                color: colors.textSecondary,
                marginBottom: 12,
              }}
            >
              {popularity?.source === "reported"
                ? "SELF-REPORTED LIVE PULSE"
                : "ESTIMATED FROM TYPICAL TRAFFIC PATTERNS"}
            </Text>

            {popularity?.isLimitedPreview ? (
              <Pressable
                onPress={() => {
                  setPaywallFeature("live_pulse_full");
                  setPaywallVisible(true);
                }}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  padding: 14,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    letterSpacing: 1,
                    marginBottom: 6,
                  }}
                >
                  FULL LIVE PULSE REQUIRES VIBE PASS
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 9,
                    color: colors.textSecondary,
                    lineHeight: 16,
                  }}
                >
                  Explorer shows busy-now only. Upgrade to unlock hourly pulse
                  charts and best-time recommendations.
                </Text>
              </Pressable>
            ) : timelineBars.length > 0 ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-end",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                {timelineBars.map((entry) => (
                  <View
                    key={entry.hour}
                    style={{ flex: 1, alignItems: "center" }}
                  >
                    <View
                      style={{
                        width: "100%",
                        height: 84,
                        borderWidth: 1,
                        borderColor: colors.border,
                        justifyContent: "flex-end",
                        padding: 3,
                      }}
                    >
                      <View
                        style={{
                          height: `${entry.busynessPct}%`,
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
                              : colors.textPrimary,
                        }}
                      />
                    </View>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 8,
                        color: colors.textSecondary,
                        marginTop: 6,
                      }}
                    >
                      {entry.hour}:00
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {mapCoordinate ? (
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                height: 180,
                marginBottom: 24,
                overflow: "hidden",
              }}
            >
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
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                marginBottom: 24,
                padding: 16,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  letterSpacing: 2,
                }}
              >
                LOCATION MAP
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.textPrimary,
                  marginTop: 8,
                  textTransform: "uppercase",
                }}
              >
                Coordinates unavailable
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: colors.textSecondary,
                  lineHeight: 18,
                  marginTop: 8,
                }}
              >
                This venue does not have verified map coordinates yet. Use the
                listed address or the Maps button below when available.
              </Text>
            </View>
          )}

          <View style={{ marginBottom: 24 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  letterSpacing: 2,
                }}
              >
                [02]
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                }}
              >
                Menu
              </Text>
              <View
                style={{ flex: 1, height: 1, backgroundColor: colors.border }}
              />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                }}
              >
                {restaurant.menu.length} ITEMS
              </Text>
            </View>

            {restaurant.menu
              .slice(menuPage * ITEMS_PER_PAGE, (menuPage + 1) * ITEMS_PER_PAGE)
              .map((item, index) => {
                const isSelected = selectedMenuItems.includes(item.name);
                const dishPhoto =
                  dishPhotoByName.get(item.name.trim().toLowerCase()) ||
                  item.image;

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
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      borderTopWidth: index === 0 ? 1 : 0,
                      borderTopColor: colors.border,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                      backgroundColor: isSelected
                        ? "rgba(255,255,255,0.05)"
                        : "transparent",
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <View
                          style={{
                            width: 12,
                            height: 12,
                            borderWidth: 1,
                            borderColor: colors.textPrimary,
                            backgroundColor: isSelected
                              ? colors.textPrimary
                              : "transparent",
                          }}
                        />
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 12,
                            color: colors.textPrimary,
                            fontWeight: "700",
                            flex: 1,
                          }}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                      </View>
                      {item.description ? (
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            color: colors.textSecondary,
                            marginTop: 6,
                            marginLeft: 18,
                          }}
                        >
                          {item.description}
                        </Text>
                      ) : null}
                    </View>
                    {item.price > 0 ? (
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 12,
                          fontWeight: "900",
                          color: colors.textPrimary,
                        }}
                      >
                        ${item.price.toFixed(2)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}

            {restaurant.menu.length > ITEMS_PER_PAGE ? (
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 16,
                }}
              >
                <Pressable
                  onPress={() => setMenuPage((page) => Math.max(0, page - 1))}
                  disabled={menuPage === 0}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    opacity: menuPage === 0 ? 0.3 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color: colors.textPrimary,
                      letterSpacing: 2,
                    }}
                  >
                    PREV
                  </Text>
                </Pressable>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    letterSpacing: 2,
                  }}
                >
                  PAGE {menuPage + 1} OF{" "}
                  {Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE)}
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
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    backgroundColor: colors.textPrimary,
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    opacity:
                      menuPage >=
                      Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE) - 1
                        ? 0.3
                        : 1,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color: colors.background,
                      letterSpacing: 2,
                    }}
                  >
                    NEXT
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/*
          <View
            style={{
              marginBottom: 24,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              padding: 16,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  letterSpacing: 2,
                }}
              >
                [03]
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                }}
              >
                Community Shots
              </Text>
            </View>

            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
                lineHeight: 18,
              }}
            >
              Upload a food, ambiance, or hero shot after your visit. Every
              upload is moderated before it goes live.
            </Text>

            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              {(["ambiance", "dish"] as const).map((kind) => (
                <Pressable
                  key={kind}
                  onPress={() => setUploadKind(kind)}
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    backgroundColor:
                      uploadKind === kind
                        ? colors.textPrimary
                        : colors.background,
                    paddingVertical: 10,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color:
                        uploadKind === kind
                          ? colors.background
                          : colors.textPrimary,
                    }}
                  >
                    {kind === "ambiance" ? "VIBE SHOT" : "DISH SHOT"}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={uploadCaption}
              onChangeText={setUploadCaption}
              placeholder="Caption (optional)"
              placeholderTextColor={colors.textSecondary}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                color: colors.textPrimary,
                paddingHorizontal: 12,
                paddingVertical: 12,
                marginTop: 12,
                fontFamily: mono,
                fontSize: 11,
              }}
            />
            {uploadKind === "dish" ? (
              <TextInput
                value={uploadDishName}
                onChangeText={setUploadDishName}
                placeholder="Dish name for menu matching"
                placeholderTextColor={colors.textSecondary}
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  paddingHorizontal: 12,
                  paddingVertical: 12,
                  marginTop: 10,
                  fontFamily: mono,
                  fontSize: 11,
                }}
              />
            ) : null}

            <Pressable
              onPress={handleUploadPhoto}
              disabled={uploadingPhoto}
              style={{
                marginTop: 12,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: colors.textPrimary,
                paddingVertical: 12,
                alignItems: "center",
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Upload size={14} color={colors.background} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: "900",
                    color: colors.background,
                    letterSpacing: 2,
                  }}
                >
                  {uploadingPhoto ? "UPLOADING..." : "UPLOAD PHOTO"}
                </Text>
              </View>
            </Pressable>
          </View>
          */}

          {restaurant.locations.length > 0 ? (
            <View style={{ marginBottom: 24 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    letterSpacing: 2,
                  }}
                >
                  [04]
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 14,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    textTransform: "uppercase",
                    letterSpacing: 2,
                  }}
                >
                  Contact
                </Text>
                <View
                  style={{ flex: 1, height: 1, backgroundColor: colors.border }}
                />
              </View>

              {restaurant.locations.map((location, index) => (
                <View
                  key={`${location.title}-${index}`}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 16,
                    marginBottom: 8,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 12,
                      fontWeight: "700",
                      color: colors.textPrimary,
                      textTransform: "uppercase",
                      marginBottom: 8,
                    }}
                  >
                    {location.title}
                  </Text>
                  {location.address ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 4,
                      }}
                    >
                      <MapPin size={10} color={colors.textPrimary} />
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textSecondary,
                          flex: 1,
                        }}
                      >
                        {location.address}
                      </Text>
                    </View>
                  ) : null}
                  {location.phone ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <Phone size={10} color={colors.textPrimary} />
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textSecondary,
                        }}
                      >
                        {location.phone}
                      </Text>
                    </View>
                  ) : null}
                  {location.website ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Globe size={10} color={colors.textPrimary} />
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textPrimary,
                        }}
                        numberOfLines={1}
                      >
                        {location.website}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ marginBottom: 40 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  letterSpacing: 2,
                }}
              >
                [05]
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                }}
              >
                Meal Combos
              </Text>
              <View
                style={{ flex: 1, height: 1, backgroundColor: colors.border }}
              />
            </View>

            {selectedMenuItems.length > 0 ? (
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
                    fontSize: 10,
                    color: colors.textPrimary,
                    letterSpacing: 1,
                  }}
                >
                  {selectedMenuItems.length} ITEM(S) PRESELECTED
                </Text>
                <Pressable onPress={() => setSelectedMenuItems([])}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                      textDecorationLine: "underline",
                    }}
                  >
                    CLEAR
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                padding: 16,
                marginBottom: 8,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textSecondary,
                    letterSpacing: 2,
                  }}
                >
                  BUDGET
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 18,
                    fontWeight: "900",
                    color: colors.textPrimary,
                  }}
                >
                  ${comboBudget}
                </Text>
              </View>
              <Slider
                minimumValue={5}
                maximumValue={150}
                step={5}
                value={comboBudget}
                onValueChange={(value: number) =>
                  setComboBudget(Math.round(value))
                }
                minimumTrackTintColor={colors.textPrimary}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.textPrimary}
              />
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
              {([1, 2, 3] as const).map((count) => (
                <Pressable
                  key={count}
                  onPress={() => setComboPeople(count)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    alignItems: "center",
                    borderWidth: 1,
                    borderColor:
                      comboPeople === count
                        ? colors.textPrimary
                        : colors.border,
                    backgroundColor:
                      comboPeople === count
                        ? colors.textPrimary
                        : colors.background,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      fontWeight: "900",
                      color:
                        comboPeople === count
                          ? colors.background
                          : colors.textSecondary,
                      letterSpacing: 2,
                    }}
                  >
                    {count === 1 ? "SOLO" : count === 2 ? "DUO" : "CREW"}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={fetchCombos}
              disabled={comboState === "loading"}
              style={{
                borderWidth: 1.5,
                borderColor: colors.textPrimary,
                borderRadius: 6,
                backgroundColor: colors.textPrimary,
                paddingVertical: 16,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                gap: 8,
                shadowColor: colors.accent,
                shadowOffset: { width: DEPTH.md, height: DEPTH.md },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 6,
                opacity: comboState === "loading" ? 0.6 : 1,
              }}
            >
              {comboState === "loading" ? (
                <ActivityIndicator size="small" color={colors.background} />
              ) : (
                <Sparkles size={14} color={colors.background} />
              )}
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: "900",
                  color: colors.background,
                  textTransform: "uppercase",
                  letterSpacing: 4,
                }}
              >
                {comboState === "loading" ? "GENERATING..." : "GET COMBOS"}
              </Text>
            </Pressable>

            {comboState === "error" ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: "#f87171",
                  padding: 16,
                  marginTop: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    color: "#f87171",
                    textAlign: "center",
                  }}
                >
                  {comboError}
                </Text>
              </View>
            ) : null}

            {comboState === "ready"
              ? combos.map((combo, index) => (
                  <View
                    key={`${combo.combo_name}-${index}`}
                    style={{
                      borderWidth: 1.5,
                      borderColor: colors.textPrimary,
                      borderRadius: 6,
                      backgroundColor: colors.surface,
                      marginTop: 14,
                      shadowColor: colors.hardShadow,
                      shadowOffset: { width: DEPTH.sm, height: DEPTH.sm },
                      shadowOpacity: 1,
                      shadowRadius: 0,
                      elevation: 5,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: 12,
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                          flex: 1,
                        }}
                      >
                        <Utensils size={12} color={colors.textPrimary} />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 12,
                              fontWeight: "900",
                              color: colors.textPrimary,
                              textTransform: "uppercase",
                            }}
                            numberOfLines={1}
                          >
                            {combo.combo_name}
                          </Text>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 9,
                              color: colors.textSecondary,
                              marginTop: 2,
                            }}
                          >
                            $
                            {(
                              combo.combo_total / Math.max(comboPeople, 1)
                            ).toFixed(2)}{" "}
                            per person
                          </Text>
                        </View>
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 6 }}>
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 15,
                            fontWeight: "900",
                            color: colors.accent,
                          }}
                        >
                          ${combo.combo_total.toFixed(2)}
                        </Text>
                        <Pressable
                          onPress={() => handleCopySplit(combo)}
                          style={{
                            borderWidth: 1,
                            borderColor: colors.textPrimary,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                          }}
                        >
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <Copy size={10} color={colors.textPrimary} />
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 8,
                                color: colors.textPrimary,
                                letterSpacing: 1,
                              }}
                            >
                              COPY SPLIT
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
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderBottomWidth:
                            itemIndex < combo.items.length - 1 ? 1 : 0,
                          borderBottomColor: "#1a1a1a",
                        }}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            flex: 1,
                          }}
                        >
                          {item.is_extra ? (
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 8,
                                color: colors.textSecondary,
                                borderWidth: 1,
                                borderColor: colors.textSecondary,
                                paddingHorizontal: 4,
                                paddingVertical: 1,
                              }}
                            >
                              ADD
                            </Text>
                          ) : null}
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 11,
                              color: item.is_extra
                                ? colors.textSecondary
                                : colors.textPrimary,
                              flex: 1,
                            }}
                            numberOfLines={1}
                          >
                            {item.dish}
                          </Text>
                        </View>
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 11,
                            color: colors.textSecondary,
                            marginLeft: 8,
                          }}
                        >
                          ${item.price.toFixed(2)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))
              : null}
          </View>

          <View style={{ marginBottom: 40 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  letterSpacing: 2,
                }}
              >
                [06]
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 14,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                }}
              >
                Reviews
              </Text>
              <View
                style={{ flex: 1, height: 1, backgroundColor: colors.border }}
              />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                }}
              >
                {reviews.length === 0
                  ? "NO REVIEWS YET"
                  : `★ ${computeAvgRating(reviews)} (${reviews.length})`}
              </Text>
            </View>

            {user ? (
              <View style={{ marginBottom: 16 }}>
                {!reviewFormVisible && !myReview ? (
                  <Pressable
                    onPress={() => setReviewFormVisible(true)}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      paddingVertical: 14,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        fontWeight: "900",
                        color: colors.textPrimary,
                        letterSpacing: 2,
                      }}
                    >
                      + WRITE A REVIEW
                    </Text>
                  </Pressable>
                ) : (
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      padding: 16,
                      gap: 12,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: colors.textSecondary,
                        letterSpacing: 2,
                      }}
                    >
                      YOUR RATING
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Pressable
                          key={star}
                          onPress={() => setReviewRating(star)}
                          style={{ padding: 4 }}
                        >
                          <Text
                            style={{
                              fontSize: 24,
                              opacity: star <= reviewRating ? 1 : 0.25,
                            }}
                          >
                            ★
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <TextInput
                      placeholder="TELL OTHERS WHAT YOU THOUGHT..."
                      placeholderTextColor={colors.textSecondary}
                      value={reviewBody}
                      onChangeText={setReviewBody}
                      multiline
                      numberOfLines={3}
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        color: colors.textPrimary,
                        borderWidth: 1,
                        borderColor: colors.border,
                        padding: 10,
                        minHeight: 72,
                        textAlignVertical: "top",
                      }}
                    />

                    <View style={{ flexDirection: "row", gap: 8 }}>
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
                            const freshReviews = await getReviews(
                              restaurant.id,
                            );
                            setReviews(freshReviews);
                          } catch (error: any) {
                            if (error?.message === WRITE_REVIEW_GATE_ERROR) {
                              setPaywallFeature("write_reviews");
                              setPaywallVisible(true);
                            } else {
                              showNotice(
                                "Review unavailable",
                                error?.message ??
                                  "Could not submit your review right now.",
                              );
                            }
                          } finally {
                            setReviewSubmitting(false);
                          }
                        }}
                        disabled={reviewRating === 0 || reviewSubmitting}
                        style={({ pressed }) => ({
                          flex: 1,
                          paddingVertical: 12,
                          alignItems: "center",
                          borderWidth: 1,
                          borderColor: colors.textPrimary,
                          backgroundColor: colors.textPrimary,
                          opacity:
                            reviewRating === 0 || reviewSubmitting || pressed
                              ? 0.6
                              : 1,
                        })}
                      >
                        {reviewSubmitting ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.background}
                          />
                        ) : (
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 11,
                              fontWeight: "900",
                              color: colors.background,
                              letterSpacing: 2,
                            }}
                          >
                            {myReview ? "UPDATE" : "SUBMIT"}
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
                        style={{
                          flex: 1,
                          paddingVertical: 12,
                          alignItems: "center",
                          borderWidth: 1,
                          borderColor: colors.border,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 11,
                            color: colors.textSecondary,
                            letterSpacing: 2,
                          }}
                        >
                          CANCEL
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {myReview && !reviewFormVisible ? (
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: 12,
                      marginTop: 8,
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textSecondary,
                        }}
                      >
                        YOUR REVIEW
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 14,
                          color: colors.textPrimary,
                          marginTop: 4,
                        }}
                      >
                        {"★".repeat(myReview.rating)}
                        {"☆".repeat(5 - myReview.rating)}
                      </Text>
                      {myReview.body ? (
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            color: colors.textSecondary,
                            marginTop: 4,
                          }}
                        >
                          {myReview.body}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable onPress={() => setReviewFormVisible(true)}>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textPrimary,
                          textDecorationLine: "underline",
                        }}
                      >
                        EDIT
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : (
              <Pressable
                onPress={() => router.push("/settings")}
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: 16,
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    color: colors.textSecondary,
                    textAlign: "center",
                    lineHeight: 20,
                  }}
                >
                  SIGN IN TO LEAVE A REVIEW
                </Text>
              </Pressable>
            )}

            {reviews
              .filter((review) => review.id !== myReview?.id)
              .slice(0, 5)
              .map((review) => (
                <View
                  key={review.id}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 14,
                    marginBottom: 8,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 6,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 14,
                        color: colors.textPrimary,
                      }}
                    >
                      {"★".repeat(review.rating)}
                      {"☆".repeat(5 - review.rating)}
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        color: colors.textSecondary,
                      }}
                    >
                      {new Date(review.created_at)
                        .toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                        .toUpperCase()}
                    </Text>
                  </View>
                  {review.body ? (
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        color: colors.textSecondary,
                        lineHeight: 18,
                      }}
                    >
                      {review.body}
                    </Text>
                  ) : (
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: colors.border,
                        fontStyle: "italic",
                      }}
                    >
                      No comment left.
                    </Text>
                  )}
                </View>
              ))}
          </View>
        </View>
      </Animated.ScrollView>

      {primaryPhone || primaryMapsLink ? (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 640,
              backgroundColor: colors.background,
              borderTopWidth: 1,
              borderTopColor: colors.textPrimary,
              flexDirection: "row",
              padding: 12,
              gap: 8,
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
                gap: isSmall ? 4 : 8,
                paddingVertical: isSmall ? 12 : 16,
                borderWidth: 2,
                borderColor: colors.textPrimary,
                backgroundColor: colors.textPrimary,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Phone size={isSmall ? 14 : 16} color={colors.background} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: isSmall ? 10 : 13,
                  fontWeight: "900",
                  color: colors.background,
                  letterSpacing: isSmall ? 1 : 3,
                  textAlign: "center",
                }}
              >
                CALL OR BOOK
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
                gap: isSmall ? 4 : 8,
                paddingVertical: isSmall ? 12 : 16,
                borderWidth: 2,
                borderColor: colors.textPrimary,
                backgroundColor: primaryPhone
                  ? colors.background
                  : colors.textPrimary,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <MapPin
                size={isSmall ? 14 : 16}
                color={primaryPhone ? colors.textPrimary : colors.background}
              />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: isSmall ? 10 : 13,
                  fontWeight: "900",
                  color: primaryPhone ? colors.textPrimary : colors.background,
                  letterSpacing: isSmall ? 1 : 3,
                  textAlign: "center",
                }}
              >
                VIEW MAPS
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

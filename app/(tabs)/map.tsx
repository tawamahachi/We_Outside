import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import { useTheme } from "@/context/ThemeContext";
import { copyText } from "@/lib/clipboard";
import { DEFAULT_MAP_REGION } from "@/lib/location-config";
import { blurActiveElementWeb } from "@/lib/web-a11y";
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

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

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
  const router = useRouter();
  const [spots, setSpots] = useState<PopularityMapSpot[]>([]);
  const [allRestaurants, setAllRestaurants] = useState<RestaurantListItem[]>(
    [],
  );
  const [search, setSearch] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [previewSpot, setPreviewSpot] = useState<PopularityMapSpot | null>(
    null,
  );
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<RestaurantListItem | null>(null);
  const [comboBudget, setComboBudget] = useState(30);
  const [comboPeople, setComboPeople] = useState(2);
  const [comboState, setComboState] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [combos, setCombos] = useState<MealOption[]>([]);
  const [comboError, setComboError] = useState("");
  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [radiusKm, setRadiusKm] = useState(3);
  const [showRadiusControl, setShowRadiusControl] = useState(false);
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
      setWebRegion({
        latitude: lat,
        longitude: lng,
        latitudeDelta: delta,
        longitudeDelta: delta,
      });
    } else {
      mapRef.current?.animateToRegion(
        {
          latitude: lat,
          longitude: lng,
          latitudeDelta: delta,
          longitudeDelta: delta,
        },
        400,
      );
    }
  }, []);

  useEffect(() => {
    Promise.all([getMapPopularitySnapshot(), getAllRestaurants()]).then(
      ([mapSpots, restaurants]) => {
        setSpots(mapSpots);
        setAllRestaurants(restaurants);
      },
    );
  }, []);

  const suggestions = useMemo(() => {
    if (!search.trim() || search.length < 2) return [];
    const q = search.toLowerCase();
    return spots
      .filter(
        (spot) =>
          spot.restaurantName.toLowerCase().includes(q) ||
          spot.title.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [search, spots]);

  const filteredSpots = useMemo(() => {
    const now = new Date();
    let result = [...spots];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((spot) => {
        const haystack =
          `${spot.restaurantName} ${spot.title} ${spot.category}`.toLowerCase();
        return haystack.includes(q);
      });
    }

    if (userLocation && showRadiusControl) {
      result = result.filter((spot) => {
        const distance = getDistanceKm(
          userLocation.latitude,
          userLocation.longitude,
          spot.latitude,
          spot.longitude,
        );
        return distance <= radiusKm;
      });
    }

    if (filterOpenNow) {
      result = result.filter((spot) => spot.isOpenNow === true);
    }

    if (filterUnder20) {
      result = result.filter((spot) => spot.costPerPerson <= 20);
    }

    if (filterTopRated) {
      result = result.filter((spot) => spot.rating >= 4.4);
    }

    if (filterNewThisMonth) {
      result = result.filter((spot) => {
        const createdAt = new Date(spot.createdAt);
        const diffDays = Math.floor(
          (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24),
        );
        return diffDays <= 31;
      });
    }

    if (dietaryFilters.length) {
      result = result.filter((spot) =>
        dietaryFilters.every((diet) => spot.dietaryTags.includes(diet)),
      );
    }

    result.sort((a, b) => {
      if (sortMode === "rating") return b.rating - a.rating;
      if (sortMode === "price") return a.costPerPerson - b.costPerPerson;
      if (!userLocation) return b.rating - a.rating;

      const distanceA = getDistanceKm(
        userLocation.latitude,
        userLocation.longitude,
        a.latitude,
        a.longitude,
      );
      const distanceB = getDistanceKm(
        userLocation.latitude,
        userLocation.longitude,
        b.latitude,
        b.longitude,
      );
      return distanceA - distanceB;
    });

    return result;
  }, [
    dietaryFilters,
    filterNewThisMonth,
    filterOpenNow,
    filterTopRated,
    filterUnder20,
    radiusKm,
    search,
    showRadiusControl,
    sortMode,
    spots,
    userLocation,
  ]);

  function toggleDietaryFilter(tag: string) {
    setDietaryFilters((prev) =>
      prev.includes(tag)
        ? prev.filter((entry) => entry !== tag)
        : [...prev, tag],
    );
  }

  function selectSpot(spot: PopularityMapSpot) {
    blurActiveElementWeb();
    setSearch(spot.restaurantName);
    setShowSuggestions(false);
    setPreviewSpot(spot);
    animateTo(spot.latitude, spot.longitude, 0.02);
  }

  function openComboSheet(spot: PopularityMapSpot) {
    const restaurant = allRestaurants.find(
      (entry) => entry.slug === spot.slug || entry.name === spot.restaurantName,
    );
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
      const result = await generateRestaurantCombos(
        selectedRestaurant.name,
        comboBudget,
        comboPeople,
      );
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
    await copyText(
      buildSplitCopyText(selectedRestaurant.name, combo, comboPeople),
    );
  }

  function requestLocation() {
    setLocating(true);

    if (Platform.OS === "web") {
      if (!navigator.geolocation) {
        setLocating(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const nextLocation = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          };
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
        if (status !== "granted") {
          setLocating(false);
          return;
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Highest,
        });
        const nextLocation = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserLocation(nextLocation);
        animateTo(nextLocation.latitude, nextLocation.longitude, 0.05);
        setShowRadiusControl(true);
      } finally {
        setLocating(false);
      }
    })();
  }

  const nearbyCount = filteredSpots.length;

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
            title={Platform.OS === "web" ? spot.restaurantName : undefined}
            description={
              Platform.OS === "web"
                ? `${spot.category} • ${spot.priceLevel}`
                : undefined
            }
            onPress={() => {
              if (Platform.OS === "web") {
                openComboSheet(spot);
              } else {
                selectSpot(spot);
              }
            }}
          />
        ))}
      </MapView>

      <View
        style={{
          position: "absolute",
          top: 48,
          left: 16,
          right: 16,
          zIndex: 20,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            paddingHorizontal: 12,
            paddingVertical: 10,
          }}
        >
          <Search size={16} color={colors.textPrimary} />
          <TextInput
            style={{
              flex: 1,
              marginLeft: 8,
              color: colors.textPrimary,
              fontFamily: mono,
              fontSize: 12,
            }}
            placeholder="SEARCH RESTAURANTS..."
            placeholderTextColor={colors.textSecondary}
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
          />
          {search.length > 0 ? (
            <Pressable
              onPress={() => {
                setSearch("");
                setShowSuggestions(false);
              }}
            >
              <X size={14} color={colors.textPrimary} />
            </Pressable>
          ) : null}
        </View>

        {showSuggestions && suggestions.length > 0 ? (
          <View
            style={{
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              borderTopWidth: 0,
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
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderBottomWidth: index < suggestions.length - 1 ? 1 : 0,
                  borderBottomColor: colors.border,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textPrimary,
                  }}
                >
                  ▸
                </Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: colors.textPrimary,
                      fontWeight: "700",
                    }}
                    numberOfLines={1}
                  >
                    {spot.restaurantName}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                    numberOfLines={1}
                  >
                    {spot.currentLabel} · {spot.priceLevel}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.textPrimary,
                  }}
                >
                  {spot.rating.toFixed(1)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 10 }}
        >
          {[
            {
              label: "Open Now",
              active: filterOpenNow,
              onPress: () => setFilterOpenNow((value) => !value),
            },
            {
              label: "Under $20/pp",
              active: filterUnder20,
              onPress: () => setFilterUnder20((value) => !value),
            },
            {
              label: "Top Rated",
              active: filterTopRated,
              onPress: () => setFilterTopRated((value) => !value),
            },
            {
              label: "New This Month",
              active: filterNewThisMonth,
              onPress: () => setFilterNewThisMonth((value) => !value),
            },
          ].map((chip) => (
            <Pressable
              key={chip.label}
              onPress={chip.onPress}
              style={{
                marginRight: 8,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: chip.active
                  ? colors.textPrimary
                  : colors.background,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  fontWeight: "900",
                  color: chip.active ? colors.background : colors.textPrimary,
                  letterSpacing: 1,
                }}
              >
                {chip.label.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 8 }}
        >
          {(["Distance", "Rating", "Price"] as const).map((label) => {
            const active = sortMode === label.toLowerCase();
            return (
              <Pressable
                key={label}
                onPress={() => setSortMode(label.toLowerCase() as SortMode)}
                style={{
                  marginRight: 8,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  backgroundColor: active
                    ? colors.textPrimary
                    : colors.background,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: "900",
                    color: active ? colors.background : colors.textPrimary,
                  }}
                >
                  SORT: {label.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}

          {(["Vegetarian", "Halal", "Gluten-free"] as const).map((label) => {
            const active = dietaryFilters.includes(label);
            return (
              <Pressable
                key={label}
                onPress={() => toggleDietaryFilter(label)}
                style={{
                  marginRight: 8,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  backgroundColor: active
                    ? colors.textPrimary
                    : colors.background,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: "900",
                    color: active ? colors.background : colors.textPrimary,
                  }}
                >
                  {label.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View
          style={{
            marginTop: 8,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
            }}
          >
            {nearbyCount} SPOT{nearbyCount === 1 ? "" : "S"} ·{" "}
            {heatmapEnabled ? "HEATMAP ON" : "HEATMAP OFF"}
          </Text>
          <Pressable
            onPress={() => setHeatmapEnabled((value) => !value)}
            style={{
              borderWidth: 1,
              borderColor: colors.textPrimary,
              paddingHorizontal: 10,
              paddingVertical: 8,
              backgroundColor: heatmapEnabled
                ? colors.textPrimary
                : colors.background,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                fontWeight: "900",
                color: heatmapEnabled ? colors.background : colors.textPrimary,
              }}
            >
              LIVE AREAS
            </Text>
          </Pressable>
        </View>
      </View>

      {showRadiusControl && userLocation ? (
        <View
          style={{
            position: "absolute",
            top: 208,
            left: 16,
            right: 16,
            zIndex: 20,
          }}
        >
          <View
            style={{
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              padding: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 6,
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Radar size={14} color={colors.textPrimary} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    color: colors.textPrimary,
                    fontWeight: "700",
                    textTransform: "uppercase",
                  }}
                >
                  Radius
                </Text>
              </View>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 14,
                    fontWeight: "900",
                    color: colors.textPrimary,
                  }}
                >
                  {radiusKm} KM
                </Text>
                <Pressable onPress={() => setShowRadiusControl(false)}>
                  <X size={14} color={colors.textPrimary} />
                </Pressable>
              </View>
            </View>
            <WebSafeSlider
              minimumValue={0.5}
              maximumValue={15}
              step={0.5}
              value={radiusKm}
              onValueChange={setRadiusKm}
              minimumTrackTintColor={colors.textPrimary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.textPrimary}
              style={{ width: "100%", height: 32 }}
            />
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
                textAlign: "center",
              }}
            >
              {nearbyCount} SPOT{nearbyCount === 1 ? "" : "S"} IN RANGE
            </Text>
          </View>
        </View>
      ) : null}

      <View
        style={{
          position: "absolute",
          right: 16,
          bottom: 100,
          gap: 8,
          zIndex: 10,
        }}
      >
        <Pressable
          onPress={requestLocation}
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: colors.textPrimary,
            backgroundColor: userLocation
              ? colors.textPrimary
              : colors.background,
          }}
        >
          {locating ? (
            <ActivityIndicator
              size="small"
              color={userLocation ? colors.background : colors.textPrimary}
            />
          ) : (
            <Locate
              size={18}
              color={userLocation ? colors.background : colors.textPrimary}
            />
          )}
        </Pressable>

        {userLocation ? (
          <Pressable
            onPress={() => setShowRadiusControl((value) => !value)}
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: colors.textPrimary,
              backgroundColor: showRadiusControl
                ? colors.textPrimary
                : colors.background,
            }}
          >
            <Radar
              size={18}
              color={showRadiusControl ? colors.background : colors.textPrimary}
            />
          </Pressable>
        ) : null}
      </View>

      {previewSpot && !selectedRestaurant ? (
        <View
          style={{
            position: "absolute",
            bottom: 100,
            left: 16,
            right: 72,
            zIndex: 20,
          }}
        >
          <Pressable
            onPress={() => openComboSheet(previewSpot)}
            style={{
              borderWidth: 1,
              borderColor: colors.textPrimary,
              backgroundColor: colors.background,
              shadowColor: colors.textPrimary,
              shadowOffset: { width: 6, height: 6 },
              shadowOpacity: 1,
              shadowRadius: 0,
              elevation: 8,
            }}
          >
            <View style={{ padding: 16 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 14,
                      fontWeight: "900",
                      color: colors.textPrimary,
                      textTransform: "uppercase",
                    }}
                    numberOfLines={1}
                  >
                    {previewSpot.restaurantName}
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 8,
                      marginTop: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: colors.textPrimary,
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                      }}
                    >
                      {previewSpot.priceLevel}
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: colors.textSecondary,
                      }}
                    >
                      {previewSpot.currentLabel}
                    </Text>
                    {previewSpot.bestTimeLabel ? (
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textSecondary,
                        }}
                      >
                        BEST: {previewSpot.bestTimeLabel}
                      </Text>
                    ) : previewSpot.isLimitedPreview ? (
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textSecondary,
                        }}
                      >
                        BEST: VIBE PASS+
                      </Text>
                    ) : null}
                  </View>
                </View>
                <Pressable
                  onPress={() => setPreviewSpot(null)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    padding: 4,
                  }}
                >
                  <X size={12} color={colors.textPrimary} />
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <Pressable
                  onPress={() => router.push(`/restaurant/${previewSpot.slug}`)}
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    paddingVertical: 10,
                    alignItems: "center",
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
                    OPEN PAGE
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => openComboSheet(previewSpot)}
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    backgroundColor: colors.textPrimary,
                    paddingVertical: 10,
                    alignItems: "center",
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
                    GET COMBOS
                  </Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        </View>
      ) : null}

      {selectedRestaurant ? (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 30,
            height: "78%",
            borderTopWidth: 1,
            borderTopColor: colors.textPrimary,
          }}
        >
          <View style={{ backgroundColor: colors.background, flex: 1 }}>
            <View
              style={{ alignItems: "center", paddingTop: 10, paddingBottom: 6 }}
            >
              <View
                style={{
                  width: 40,
                  height: 2,
                  backgroundColor: colors.textPrimary,
                }}
              />
            </View>

            <ScrollView
              style={{ flex: 1, paddingHorizontal: 16 }}
              contentContainerStyle={{ paddingBottom: 100 }}
              showsVerticalScrollIndicator={false}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  marginBottom: 16,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Pressable
                    onPress={() =>
                      router.push(`/restaurant/${selectedRestaurant.slug}`)
                    }
                    hitSlop={8}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 18,
                        fontWeight: "900",
                        color: colors.textPrimary,
                        textTransform: "uppercase",
                        textDecorationLine: "underline",
                      }}
                    >
                      {selectedRestaurant.name}
                    </Text>
                  </Pressable>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                      marginTop: 6,
                    }}
                  >
                    PLAN THE SPLIT BEFORE THE CREW ARRIVES
                  </Text>
                </View>
                <Pressable
                  onPress={closeSheet}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    padding: 6,
                  }}
                >
                  <X size={14} color={colors.textPrimary} />
                </Pressable>
              </View>

              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: 16,
                  marginBottom: 12,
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
                      fontSize: 28,
                      fontWeight: "900",
                      color: colors.textPrimary,
                    }}
                  >
                    ${comboBudget}
                  </Text>
                </View>
                <WebSafeSlider
                  minimumValue={10}
                  maximumValue={150}
                  step={5}
                  value={comboBudget}
                  onValueChange={setComboBudget}
                  minimumTrackTintColor={colors.textPrimary}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.textPrimary}
                  style={{ width: "100%", height: 36 }}
                />

                <View style={{ flexDirection: "row", gap: 6, marginTop: 12 }}>
                  {[1, 2, 3].map((count) => (
                    <Pressable
                      key={count}
                      onPress={() => setComboPeople(count)}
                      style={{
                        flex: 1,
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        backgroundColor:
                          comboPeople === count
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
                            comboPeople === count
                              ? colors.background
                              : colors.textPrimary,
                        }}
                      >
                        {count === 1 ? "SOLO" : count === 2 ? "DUO" : "CREW"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <Pressable
                onPress={fetchCombos}
                style={{
                  backgroundColor: colors.textPrimary,
                  paddingVertical: 15,
                  alignItems: "center",
                  marginBottom: 16,
                  flexDirection: "row",
                  justifyContent: "center",
                  gap: 8,
                  borderWidth: 1.5,
                  borderColor: colors.textPrimary,
                  borderRadius: 6,
                  shadowColor: colors.accent,
                  shadowOffset: { width: 4, height: 4 },
                  shadowOpacity: 1,
                  shadowRadius: 0,
                  elevation: 5,
                }}
              >
                <Sparkles size={14} color={colors.background} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    fontWeight: "900",
                    color: colors.background,
                    letterSpacing: 2,
                  }}
                >
                  {comboState === "ready" ? "REGENERATE" : "GET COMBOS"}
                </Text>
              </Pressable>

              {comboState === "loading" ? (
                <View
                  style={{
                    alignItems: "center",
                    paddingVertical: 32,
                    marginBottom: 16,
                  }}
                >
                  <ActivityIndicator size="large" color={colors.textPrimary} />
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: colors.textSecondary,
                      marginTop: 12,
                      letterSpacing: 2,
                    }}
                  >
                    DESIGNING COMBOS...
                  </Text>
                </View>
              ) : null}

              {comboState === "error" ? (
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: "#f87171",
                    padding: 16,
                    marginBottom: 16,
                    alignItems: "center",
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

              {comboState === "ready" ? (
                <View>
                  {combos.map((combo, index) => (
                    <View
                      key={`${combo.combo_name}-${index}`}
                      style={{
                        marginBottom: 14,
                        borderWidth: 1.5,
                        borderColor: colors.textPrimary,
                        borderRadius: 6,
                        backgroundColor: colors.surface,
                        shadowColor: colors.hardShadow,
                        shadowOffset: { width: 4, height: 4 },
                        shadowOpacity: 1,
                        shadowRadius: 0,
                        elevation: 4,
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
                                fontWeight: "700",
                                color: colors.textPrimary,
                              }}
                            >
                              {combo.combo_name}
                            </Text>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 9,
                                color: colors.textSecondary,
                              }}
                            >
                              $
                              {(
                                combo.combo_total / Math.max(comboPeople, 1)
                              ).toFixed(2)}{" "}
                              / person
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

                      <View style={{ padding: 12 }}>
                        {combo.items.map((item, itemIndex) => (
                          <View
                            key={`${item.dish}-${itemIndex}`}
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              alignItems: "center",
                              paddingVertical: 4,
                              borderBottomWidth:
                                itemIndex < combo.items.length - 1 ? 1 : 0,
                              borderBottomColor: "#1a1a1a",
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                color: item.is_extra
                                  ? "#f87171"
                                  : colors.textSecondary,
                                flex: 1,
                              }}
                              numberOfLines={1}
                            >
                              {item.is_extra ? "+ " : "· "}
                              {item.dish}
                            </Text>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                color: item.is_extra
                                  ? "#f87171"
                                  : colors.textSecondary,
                              }}
                            >
                              ${item.price}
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
        </View>
      ) : null}
    </View>
  );
}

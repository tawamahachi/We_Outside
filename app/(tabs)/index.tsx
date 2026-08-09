import { useState, useEffect, useMemo } from "react";
import { View, Text, ScrollView, RefreshControl, Modal, StyleSheet, Platform, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tag, X } from "lucide-react-native";
import Animated, {
  useSharedValue,
  useAnimatedScrollHandler,
  FadeInDown,
} from "react-native-reanimated";
import { getAllRestaurants, groupRestaurants, isFoodVenue, restaurantGroups, venueImageSource, type RestaurantListItem } from "@/lib/restaurants";
import { useAuth } from "@/context/AuthContext";
import { generateRestaurantCombos, prefetchRestaurantCombos, type MealOption } from "@/lib/ai-planner";
import { getMapPopularitySnapshot, type PopularityMapSpot } from "@/lib/occupancy";
import { formatPromoLine, getLivePromos, type LivePromo } from "@/lib/promos";
import { searchVenuesByIntent } from "@/lib/venue-search";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { SignInPrompt } from "@/components/SignInPrompt";
import { SoftCard, PressableScale, DesktopContainer } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW, SOFT_SHADOW_SM, DESKTOP_BREAKPOINT, DESKTOP_MAX_WIDTH } from "@/lib/design";
import { trackEvent } from "@/lib/analytics";
import { useTheme } from "@/context/ThemeContext";
import { getTimeLabel, inferCurrentArea, loadStoredPrefs } from "@/lib/concierge";

function blurActiveElementWeb() {
  if (Platform.OS !== "web") return;
  (globalThis as any)?.document?.activeElement?.blur?.();
}

function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function seededShuffle<T>(arr: T[], seed: string): T[] {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (Math.imul(31, s) + seed.charCodeAt(i)) | 0;
  const rand = () => { s = (Math.imul(1664525, s) + 1013904223) | 0; return (s >>> 0) / 0xffffffff; };
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

const FILTER_CHIPS = [
  { key: "for-tonight", label: "For tonight" },
  { key: "date-night", label: "Date night" },
  { key: "rooftops", label: "Rooftops" },
  { key: "group-vibes", label: "Group vibes" },
] as const;

type FilterKey = typeof FILTER_CHIPS[number]["key"];

function statusDotColor(label: string): string {
  const l = label.toLowerCase();
  if (l.includes("quiet") || l.includes("slow")) return "#22c55e";
  if (l.includes("fill") || l.includes("busy") || l.includes("peak")) return "#f59e0b";
  return "#9E8F82";
}

const titleCase = (s: string) =>
  s.replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());

/**
 * Top the picks up so every activity group has at least one card. The picks are
 * 8 venues drawn from a mostly-food catalogue, so left alone the Cinemas /
 * Parks / Games sections would almost never appear — the grouping only helps
 * people find things if the things are actually there.
 */
function withActivityCover(
  picks: RestaurantListItem[],
  all: RestaurantListItem[],
): RestaurantListItem[] {
  const out = [...picks];
  const taken = new Set(picks.map((r) => r.id));
  const covered = new Set(picks.flatMap(restaurantGroups));
  // Best-rated representative per missing group.
  for (const r of [...all].sort((a, b) => b.rating - a.rating)) {
    if (taken.has(r.id)) continue;
    const groups = restaurantGroups(r);
    if (!groups.some((g) => g !== "food" && !covered.has(g))) continue;
    out.push(r);
    taken.add(r.id);
    groups.forEach((g) => covered.add(g));
  }
  return out;
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantListItem[]>([]);
  const [popularityMap, setPopularityMap] = useState<Record<string, PopularityMapSpot>>({});
  const [promoMap, setPromoMap] = useState<Map<string, LivePromo>>(new Map());
  const [activeFilter, setActiveFilter] = useState<FilterKey>("for-tonight");
  const [budgetAmount, setBudgetAmount] = useState(50);
  const [peopleCount, setPeopleCount] = useState(2);

  const [modalVisible, setModalVisible] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantListItem | null>(null);
  const [loadingCombos, setLoadingCombos] = useState(false);
  const [combos, setCombos] = useState<MealOption[]>([]);
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);

  const { width: screenWidth } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && screenWidth >= DESKTOP_BREAKPOINT;
  const CARD_GAP = 14;
  const CONTENT_PAD = 20;
  const colWidth = isDesktop
    ? (Math.min(screenWidth, DESKTOP_MAX_WIDTH) - CONTENT_PAD * 2 - CARD_GAP) / 2
    : undefined;

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const timeLabel = getTimeLabel();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  async function loadHomeData(refresh = false) {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [prefs, area, data, spots, promos] = await Promise.all([
        loadStoredPrefs(),
        inferCurrentArea().catch(() => "Harare"),
        // includeMenuless: parks and cinemas carry no menu, and the default feed
        // drops them — without this the activity sections would never fill.
        getAllRestaurants({ includeMenuless: true }),
        getMapPopularitySnapshot().catch(() => [] as PopularityMapSpot[]),
        getLivePromos(),
      ]);

      setBudgetAmount(prefs.budget ?? 50);
      setPeopleCount(prefs.people ?? 2);

      const map: Record<string, PopularityMapSpot> = {};
      spots.forEach((s) => { map[s.restaurantName] = s; });
      setPopularityMap(map);
      setPromoMap(promos);

      // ── RAG-powered personalized suggestions ─────────────────────────────
      // Try semantic search using user's vibe prefs + time of day + area.
      // Falls back to the existing weekly-shuffled approach on failure.
      let ragResults: RestaurantListItem[] = [];
      try {
        const lowerVibes = (prefs.vibes ?? []).map((v) => v.toLowerCase());
        if (lowerVibes.length > 0 || area) {
          const ragQuery = [
            ...lowerVibes,
            timeLabel,
            area || "Harare",
          ].join(" ");

          const searchResults = await searchVenuesByIntent(ragQuery, {
            limit: 8,
            threshold: 0.2,
          });

          if (searchResults.length >= 3) {
            const ragIds = new Set(searchResults.map((r) => r.restaurantId));
            ragResults = data.filter((r) => ragIds.has(r.id));
            // Preserve the RAG ranking order
            const rank = new Map(searchResults.map((r, i) => [r.restaurantId, i]));
            ragResults.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
          }
        }
      } catch {
        // RAG failed — will fall through to legacy approach
      }

      let picks: RestaurantListItem[];
      if (ragResults.length >= 3) {
        picks = ragResults.slice(0, 8);
      } else {
        // Legacy fallback: weekly-seeded shuffle with vibe matching
        const now = new Date();
        const weekSeed = `${session?.user?.id ?? "anon"}-${now.getFullYear()}-${getISOWeek(now)}`;
        const shuffled = seededShuffle(data, weekSeed);

        const lowerVibes = (prefs.vibes ?? []).map((v) => v.toLowerCase());
        const vibeMatches = lowerVibes.length > 0
          ? shuffled.filter((r) => r.vibes.some((v) => lowerVibes.includes(v.toLowerCase())))
          : [];
        picks = vibeMatches.length >= 3 ? vibeMatches.slice(0, 8) : shuffled.slice(0, 8);
      }
      setRestaurants(withActivityCover(picks, data));

      trackEvent(refresh ? "home_refreshed" : "home_loaded", {
        suggestion_count: data.length,
        location_hint: area || null,
        source: ragResults.length >= 3 ? "rag" : "legacy",
      }).catch(() => {});
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { loadHomeData(false); }, []);

  // Warm the combo cache at the stored defaults so tapping a card is instant.
  // Keyed on the list (and the session, which can land after the first load) so
  // it re-runs whenever either changes; cached venues cost nothing to re-check.
  // Food venues only — there is no meal combo to build for a park.
  useEffect(() => {
    if (!session || restaurants.length === 0) return;
    prefetchRestaurantCombos(
      restaurants.filter(isFoodVenue).map((r) => r.name),
      budgetAmount,
      peopleCount,
    ).catch(() => {});
  }, [session, restaurants, budgetAmount, peopleCount]);

  const filtered = useMemo(() => {
    switch (activeFilter) {
      case "date-night":
        return restaurants.filter((r) =>
          r.vibes.some((v) => ["romantic", "intimate", "date"].includes(v.toLowerCase()))
        );
      case "rooftops":
        return restaurants.filter((r) =>
          r.vibes.some((v) => ["rooftop", "outdoor", "views", "alfresco"].includes(v.toLowerCase()))
        );
      case "group-vibes":
        return restaurants.filter((r) =>
          r.vibes.some((v) => ["lively", "party", "group", "fun", "vibrant"].includes(v.toLowerCase()))
        );
      default:
        return restaurants;
    }
  }, [activeFilter, restaurants]);

  const displayList = filtered.length > 0 ? filtered : restaurants;

  // Food first, then one section per activity. A venue that does both is in
  // both — Puttery Barn shows under Food & drink AND under Games & arcades.
  const sections = useMemo(() => groupRestaurants(displayList), [displayList]);

  const handleRestaurantPress = async (r: RestaurantListItem) => {
    if (!session) {
      setShowSignInPrompt(true);
      return;
    }
    blurActiveElementWeb();
    trackEvent("home_suggestion_opened", { restaurant_id: r.id, slug: r.slug, name: r.name }).catch(() => {});
    setSelectedRestaurant(r);
    setModalVisible(true);
    setLoadingCombos(true);
    setCombos([]);
    try {
      const result = await generateRestaurantCombos(r.name, budgetAmount, peopleCount);
      setCombos(result);
    } catch { } finally { setLoadingCombos(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Sticky header — never scrolls */}
      <DesktopContainer style={{ backgroundColor: colors.background }}>
        <View style={{ paddingHorizontal: 20, paddingTop: insets.top + 14, paddingBottom: 16 }}>
          <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", letterSpacing: 2, color: colors.accent }}>
            {timeLabel.toUpperCase()} · HARARE
          </Text>
          <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "600", color: colors.textPrimary, marginTop: 8, letterSpacing: -0.6, lineHeight: 34 }}>
            {greeting}.{"\n"}
            <Text style={{ fontStyle: "italic", color: colors.accent }}>Where to tonight?</Text>
          </Text>

          {/* Filter chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginTop: 18 }}
            contentContainerStyle={{ gap: 8, flexGrow: 0 }}
          >
            {FILTER_CHIPS.map((chip) => {
              const active = activeFilter === chip.key;
              return (
                <PressableScale
                  key={chip.key}
                  onPress={() => setActiveFilter(chip.key)}
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    borderRadius: RADIUS.pill,
                    backgroundColor: active ? colors.textPrimary : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? colors.textPrimary : colors.border,
                    ...SOFT_SHADOW_SM,
                  }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: active ? colors.background : colors.textPrimary }}>
                    {chip.label}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
      </DesktopContainer>

      <Animated.ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 130 }}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadHomeData(true)}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
      <DesktopContainer>
        {/* Tonight's picks */}
        <View style={{ paddingHorizontal: 20, marginTop: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.3 }}>
              Tonight's picks
            </Text>
            <PressableScale onPress={() => router.push("/map")}>
              <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: colors.accent }}>
                See all
              </Text>
            </PressableScale>
          </View>

          {loading ? (
            <View style={{ gap: 14 }}>
              <ShimmerSkeleton height={230} radius={RADIUS.xl} />
              <ShimmerSkeleton height={230} radius={RADIUS.xl} />
              <ShimmerSkeleton height={230} radius={RADIUS.xl} />
            </View>
          ) : (
            sections.map((section) => (
            <View key={section.key} style={{ marginBottom: 22 }}>
              {/* A lone section is just "the list" — no point labelling it. */}
              {sections.length > 1 ? (
                <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", letterSpacing: 1.6, color: colors.textSecondary, marginBottom: 12 }}>
                  {section.label.toUpperCase()} · {section.venues.length}
                </Text>
              ) : null}
            <View style={isDesktop ? { flexDirection: 'row', flexWrap: 'wrap', gap: CARD_GAP } : { gap: CARD_GAP }}>
              {section.venues.map((r, i) => {
                const spot = popularityMap[r.name];
                const status = spot?.currentLabel ?? null;
                const promo = formatPromoLine(promoMap.get(r.id));
                const topVibe = r.vibes?.[0] ? titleCase(r.vibes[0]) : (r.cuisines?.[0] ? titleCase(r.cuisines[0]) : "Restaurant");
                return (
                  // Key is section-scoped: a dual venue renders in two sections.
                  <Animated.View key={`${section.key}-${r.id}`} entering={FadeInDown.delay(i * 80).springify()} style={colWidth ? { width: colWidth } : undefined}>
                    <SoftCard
                      onPress={() => handleRestaurantPress(r)}
                      radius={RADIUS.xl}
                      fill={colors.surface}
                      contentStyle={{ overflow: "hidden" }}
                    >
                      {/* Image */}
                      <View style={{ height: 195 }}>
                        <Image
                          source={venueImageSource(r.image)}
                          style={{ width: "100%", height: 195 }}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={250}
                        />
                        <LinearGradient
                          colors={["transparent", "rgba(18,12,6,0.75)"]}
                          style={StyleSheet.absoluteFill}
                        />
                        {status ? (
                          <View style={{
                            position: "absolute", top: 12, right: 12,
                            flexDirection: "row", alignItems: "center", gap: 5,
                            backgroundColor: "rgba(251,250,245,0.93)",
                            borderRadius: RADIUS.pill,
                            paddingHorizontal: 10, paddingVertical: 5,
                            ...SOFT_SHADOW_SM,
                          }}>
                            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusDotColor(status) }} />
                            <Text style={{ fontFamily: sans, fontSize: 11.5, fontWeight: "600", color: colors.textPrimary }}>{status}</Text>
                          </View>
                        ) : null}
                        {/* Promo sits opposite the live-pulse pill so the two never collide. */}
                        {promo ? (
                          <View style={{
                            position: "absolute", top: 12, left: 12, maxWidth: "58%",
                            flexDirection: "row", alignItems: "center", gap: 5,
                            backgroundColor: colors.accent,
                            borderRadius: RADIUS.pill,
                            paddingHorizontal: 10, paddingVertical: 5,
                            ...SOFT_SHADOW_SM,
                          }}>
                            <Tag size={11} color="#FFFFFF" />
                            <Text
                              style={{ fontFamily: sans, fontSize: 11.5, fontWeight: "700", color: "#FFFFFF", flexShrink: 1 }}
                              numberOfLines={1}
                            >
                              {promo}
                            </Text>
                          </View>
                        ) : null}
                        <View style={{ position: "absolute", bottom: 14, left: 16, right: 16 }}>
                          <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: "#FFFFFF", letterSpacing: -0.3 }} numberOfLines={1}>
                            {r.name}
                          </Text>
                          <Text style={{ fontFamily: sans, fontSize: 12.5, color: "rgba(255,255,255,0.82)", marginTop: 3 }} numberOfLines={1}>
                            {r.vibes?.[0] ? `${titleCase(r.vibes[0])} · ` : ""}{r.location}
                          </Text>
                        </View>
                      </View>
                      {/* Footer */}
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 }}>
                        <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }} numberOfLines={1}>
                          {topVibe} · {r.priceLevel}
                        </Text>
                        <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: colors.accent }}>
                          ★ {r.rating.toFixed(1)}
                        </Text>
                      </View>
                    </SoftCard>
                  </Animated.View>
                );
              })}
            </View>
            </View>
            ))
          )}
        </View>
      </DesktopContainer>
      </Animated.ScrollView>

      {/* Combo modal */}
      <Modal
        animationType="slide"
        transparent
        visible={modalVisible}
        onRequestClose={() => { blurActiveElementWeb(); setModalVisible(false); }}
      >
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: isDesktop ? "center" : "flex-end", alignItems: isDesktop ? "center" : "stretch" }}>
          <View
            style={{
              backgroundColor: colors.background,
              ...(isDesktop ? {
                width: '100%',
                maxWidth: 520,
                borderRadius: RADIUS.xxl,
                maxHeight: '85%' as any,
              } : {
                borderTopLeftRadius: RADIUS.xxl,
                borderTopRightRadius: RADIUS.xxl,
                maxHeight: "72%",
              }),
              padding: 24,
              paddingBottom: isDesktop ? 24 : insets.bottom + 16,
              ...SOFT_SHADOW,
              shadowOffset: { width: 0, height: isDesktop ? 8 : -8 },
            }}
          >
            <View style={{ alignSelf: "center", width: 42, height: 5, borderRadius: 999, backgroundColor: colors.border, marginBottom: 16 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.accent, letterSpacing: 1, textTransform: "uppercase", marginBottom: 5 }}>
                  ${budgetAmount} · {peopleCount === 1 ? "1 person" : `${peopleCount} people`}
                </Text>
                <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.4 }} numberOfLines={1}>
                  {selectedRestaurant?.name}
                </Text>
              </View>
              <PressableScale
                onPress={() => { blurActiveElementWeb(); setModalVisible(false); }}
                style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...SOFT_SHADOW_SM }}
              >
                <X color={colors.textPrimary} size={20} />
              </PressableScale>
            </View>

            {loadingCombos ? (
              <View style={{ flex: 1, gap: 16, paddingTop: 8 }}>
                <ShimmerSkeleton height={88} radius={RADIUS.soft} />
                <ShimmerSkeleton height={150} radius={RADIUS.soft} />
                <ShimmerSkeleton height={150} radius={RADIUS.soft} />
              </View>
            ) : combos.length > 0 ? (
              <>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 8 }}>
                  {combos.map((combo, idx) => (
                    <SoftCard key={idx} fill={colors.surface} radius={RADIUS.soft} contentStyle={{ padding: 18 }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                        <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "600", color: colors.textPrimary, flex: 1, paddingRight: 8, letterSpacing: -0.2 }}>
                          {combo.combo_name}
                        </Text>
                        <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "700", color: colors.accent }}>
                          ${combo.combo_total.toFixed(2)}
                        </Text>
                      </View>
                      <View style={{ gap: 9 }}>
                        {combo.items.map((item, itemIdx) => (
                          <View key={itemIdx} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                            <View style={{ flexDirection: "row", alignItems: "center", flex: 1, gap: 8, paddingRight: 8 }}>
                              {item.is_extra ? (
                                <Text style={{ fontFamily: sans, fontSize: 9, fontWeight: "700", color: "#b4541f", backgroundColor: "rgba(201,110,63,0.14)", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                                  EXTRA
                                </Text>
                              ) : (
                                <Text style={{ fontFamily: sans, fontSize: 13, color: colors.accent }}>›</Text>
                              )}
                              <Text style={{ fontFamily: sans, fontSize: 13.5, color: item.is_extra ? colors.textSecondary : colors.textPrimary, flex: 1 }}>
                                {(item.qty ?? 1) > 1 ? `${item.qty}× ` : ""}{item.dish}
                              </Text>
                            </View>
                            <Text style={{ fontFamily: sans, fontSize: 13.5, fontWeight: "500", color: item.is_extra ? colors.textSecondary : colors.textPrimary }}>
                              {item.is_extra ? "+" : ""}${(item.price * (item.qty ?? 1)).toFixed(2)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </SoftCard>
                  ))}
                </ScrollView>

                <SoftCard
                  flat
                  fill={colors.textPrimary}
                  radius={RADIUS.soft}
                  onPress={() => {
                    blurActiveElementWeb();
                    setModalVisible(false);
                    if (selectedRestaurant) router.push(`/restaurant/${selectedRestaurant.slug}`);
                  }}
                  contentStyle={{ paddingVertical: 16, alignItems: "center" }}
                  style={{ marginTop: 12 }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: colors.background, letterSpacing: 0.3 }}>
                    View full menu →
                  </Text>
                </SoftCard>
              </>
            ) : (
              <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
                <Text style={{ fontFamily: serif, fontSize: 16, fontStyle: "italic", color: colors.textSecondary, textAlign: "center" }}>
                  No combos fit this budget yet.{"\n"}Try nudging it up a little.
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <SignInPrompt
        visible={showSignInPrompt}
        onDismiss={() => setShowSignInPrompt(false)}
      />
    </View>
  );
}

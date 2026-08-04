import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Settings,
  Brain,
  LogIn,
  Share2,
  RefreshCw,
  CheckCircle2,
  LogOut,
  Store,
} from "lucide-react-native";
import { useState, useEffect, useCallback } from "react";
import { Image } from "expo-image";
import { venueImageSource, getVenueFeed } from "@/lib/restaurants";
import Svg, { Polygon, Circle, Line, G, Text as SvgText } from "react-native-svg";
import { useAuth } from "@/context/AuthContext";
import { getSaved } from "@/lib/favourites";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/context/ThemeContext";
import {
  buildShareUrl,
  listMySavedPlans,
  openShareSheet,
  trackSharedPlan,
  type SavedPlanRecord,
} from "@/lib/plans";
import {
  getGamificationSummary,
  getMonthlyLeaderboard,
  type GamificationSummary,
  type LeaderboardEntry,
} from "@/lib/gamification";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { tapHaptic } from "@/lib/haptics";
import { useCredits } from "@/context/CreditsContext";
import { SoftCard, DesktopContainer } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM, DESKTOP_BREAKPOINT } from "@/lib/design";

interface SavedEntry {
  slug: string;
  name: string;
  savedAt: string;
}

const TASTE_AXES: { label: string; vibeKeys: string[] }[] = [
  { label: "Chill",  vibeKeys: ["chill", "cozy", "intimate", "rustic", "minimalist", "indoor"] },
  { label: "Party",  vibeKeys: ["lively", "chaotic", "buzzing", "late night", "group hangout", "cocktails"] },
  { label: "Dining", vibeKeys: ["fine dining", "date night", "romantic", "upscale", "business", "brunch"] },
  { label: "Views",  vibeKeys: ["outdoor", "rooftop", "garden", "waterfront"] },
  { label: "Street", vibeKeys: ["quick grab", "casual", "family", "hidden gem", "artsy", "trendy"] },
];

// Floor keeps zero-score axes off the exact center; otherwise a profile that
// only hits one axis renders as a bare line instead of a polygon.
const RADAR_MIN = 0.12;

function radarCoord(score: number, i: number): { x: number; y: number } {
  const angle = ((-90 + 72 * i) * Math.PI) / 180;
  const r = (RADAR_MIN + (1 - RADAR_MIN) * Math.max(score, 0)) * 80;
  return { x: 100 + r * Math.cos(angle), y: 100 + r * Math.sin(angle) };
}

function radarPoints(scores: number[]): string {
  return scores
    .map((s, i) => {
      const { x, y } = radarCoord(s, i);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function SectionTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary }}>
        {children}
      </Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}

const WARM_PLACEHOLDERS = ["#C4956A", "#A07850", "#8B6544", "#D4A574", "#B8885C"];
function placeholderColor(slug: string) {
  return WARM_PLACEHOLDERS[slug.charCodeAt(0) % WARM_PLACEHOLDERS.length];
}

export default function ProfileScreen() {
  const { colors } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && screenWidth >= DESKTOP_BREAKPOINT;
  const router = useRouter();
  const { user, authLoading, signOut } = useAuth();
  const { credits, remainingToday, refresh: refreshCredits } = useCredits();

  const [saved, setSaved] = useState<SavedEntry[]>([]);
  const [savedImages, setSavedImages] = useState<Record<string, string>>({});
  const [plans, setPlans] = useState<SavedPlanRecord[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [summary, setSummary] = useState<GamificationSummary | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [vibeScores, setVibeScores] = useState<number[] | null>(null);
  const [vibeVisitCount, setVibeVisitCount] = useState(0);
  const [vibeLoading, setVibeLoading] = useState(false);

  const loadSaved = useCallback(async () => {
    try { setSaved(await getSaved()); } catch { setSaved([]); }
  }, []);

  const loadPlans = useCallback(async () => {
    if (!user) { setPlans([]); return; }
    setPlansLoading(true);
    try { setPlans(await listMySavedPlans()); } catch { setPlans([]); } finally { setPlansLoading(false); }
  }, [user]);

  const loadSummary = useCallback(async () => {
    if (!user) { setSummary(null); return; }
    try { setSummary(await getGamificationSummary()); } catch { setSummary(null); }
  }, [user]);

  const loadLeaderboard = useCallback(async () => {
    try { setLeaderboard(await getMonthlyLeaderboard(8)); } catch { setLeaderboard([]); }
  }, []);

  const loadVibeScores = useCallback(async () => {
    if (!user) { setVibeScores(null); return; }
    setVibeLoading(true);
    try {
      // Try actual visits first
      const { data: visitRows } = await supabase
        .from("user_visits")
        .select("restaurant_id")
        .eq("user_id", user.id)
        .limit(200);

      let restaurantIds = [...new Set(
        (visitRows ?? []).map((v) => v.restaurant_id).filter((id): id is string => !!id),
      )];
      let dataCount = restaurantIds.length;

      // Fall back to saved spots if no visit history
      if (restaurantIds.length === 0) {
        const { data: savedRows } = await supabase
          .from("user_saved_spots")
          .select("restaurant_id")
          .eq("user_id", user.id)
          .limit(100);
        restaurantIds = [...new Set(
          (savedRows ?? []).map((r) => r.restaurant_id).filter((id): id is string => !!id),
        )];
        dataCount = restaurantIds.length;
      }

      if (restaurantIds.length === 0) {
        setVibeScores(null);
        setVibeVisitCount(0);
        return;
      }

      // vibes column added by migration; not in generated types, cast the result
      const { data: rData } = await supabase
        .from("restaurants")
        .select("id, vibes" as "id")
        .in("id", restaurantIds);

      const withVibes = (rData ?? []) as { id: string; vibes?: string[] | null }[];

      const counts = TASTE_AXES.map(() => 0);
      for (const r of withVibes) {
        const vibes = Array.isArray(r.vibes) ? r.vibes : [];
        for (let i = 0; i < TASTE_AXES.length; i++) {
          if (vibes.some((v) => TASTE_AXES[i].vibeKeys.includes(v))) counts[i]++;
        }
      }

      const total = counts.reduce((a, b) => a + b, 0);
      if (total === 0) { setVibeScores(null); return; }

      const max = Math.max(...counts);
      setVibeScores(counts.map((c) => c / max));
      setVibeVisitCount(dataCount);
    } catch {
      setVibeScores(null);
    } finally {
      setVibeLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSaved();
    loadPlans();
    loadSummary();
    loadLeaderboard();
    loadVibeScores();
  }, [loadLeaderboard, loadPlans, loadSaved, loadSummary, loadVibeScores]);

  useFocusEffect(
    useCallback(() => {
      loadSaved();
    }, [loadSaved]),
  );

  useEffect(() => {
    if (saved.length === 0) return;
    // Thumbnails live on restaurant_list_view (image = primary location's
    // thumbnail); the base `restaurants` table has no image column.
    (async () => {
      try {
        const wanted = new Set(saved.map((e) => e.slug));
        const feed = await getVenueFeed();
        const map: Record<string, string> = {};
        for (const r of feed) {
          if (r.slug && wanted.has(r.slug) && r.image) map[r.slug] = r.image;
        }
        setSavedImages(map);
      } catch {
        // best-effort thumbnail hydration; ignore failures
      }
    })();
  }, [saved]);

  const refreshProfile = useCallback(async () => {
    setRefreshing(true);
    try { await Promise.all([loadSaved(), loadPlans(), loadSummary(), loadLeaderboard(), loadVibeScores(), refreshCredits()]); } finally { setRefreshing(false); }
  }, [loadLeaderboard, loadPlans, loadSaved, loadSummary, loadVibeScores, refreshCredits]);

  function asRouteParams(input: SavedPlanRecord["input_params"]) {
    return {
      budget: String(input.budget ?? 0),
      vibe: input.vibe ?? "",
      location: input.location ?? "",
      transport: input.transport ?? "",
      people: String(input.people ?? 2),
      stops: String(input.stops ?? 2),
      cuisine: input.cuisine ?? "",
    };
  }

  const memberSince = user?.created_at ? new Date(user.created_at).getFullYear() : new Date().getFullYear();
  const eveningsOut = summary?.counts?.visits ?? 0;
  const initials = (user?.user_metadata?.full_name ?? "U").charAt(0).toUpperCase();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 130 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refreshProfile}
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.surface}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <DesktopContainer maxWidth={680}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20 }}>
        <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.accent, letterSpacing: 1.5, textTransform: "uppercase" }}>
          Your account
        </Text>
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.push("/settings"); }}
          style={{ width: 36, height: 36, borderRadius: RADIUS.soft, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, ...SOFT_SHADOW_SM }}
        >
          <Settings size={16} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 24 }}>
        {authLoading ? (
          <View style={{ gap: 18 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <ShimmerSkeleton width={52} height={52} radius={26} />
              <View style={{ gap: 8, flex: 1 }}>
                <ShimmerSkeleton width="50%" height={20} radius={8} />
                <ShimmerSkeleton width="70%" height={13} radius={8} />
              </View>
            </View>
            <ShimmerSkeleton height={150} radius={RADIUS.xl} />
          </View>
        ) : user ? (
          <>
            {/* User row */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={{
                width: 52, height: 52, borderRadius: 26,
                backgroundColor: "#C4956A",
                alignItems: "center", justifyContent: "center", overflow: "hidden",
              }}>
                {user.user_metadata?.avatar_url ? (
                  <Image
                    source={{ uri: user.user_metadata.avatar_url }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: "700", color: "#FFFFFF" }}>
                    {initials}
                  </Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: "600", color: colors.textPrimary }}>
                  {user.user_metadata?.full_name ?? "User"}
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                  Member since {memberSince} · {eveningsOut} evenings out
                </Text>
              </View>
            </View>

            {/* Daily credits meter */}
            <View style={{ backgroundColor: "#1C1917", borderRadius: RADIUS.xl, padding: 22 }}>
              <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: "#6B5E57", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 8 }}>
                Daily credits
              </Text>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "700", color: "#FFFFFF", letterSpacing: -0.5 }}>
                  {remainingToday}
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 13, color: "#9B8E87" }}>
                  of {credits.dailyLimit} left today
                </Text>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.12)", marginTop: 14, overflow: "hidden" }}>
                <View
                  style={{
                    width: `${Math.round((Math.min(remainingToday, credits.dailyLimit) / Math.max(credits.dailyLimit, 1)) * 100)}%`,
                    height: "100%",
                    borderRadius: 3,
                    backgroundColor: "#E8D5B7",
                  }}
                />
              </View>
              <Text style={{ fontFamily: sans, fontSize: 11, color: "#9B8E87", marginTop: 12, lineHeight: 16 }}>
                1 credit = 1 instant plan or concierge chat · refills at midnight
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 11, color: "#6B5E57", marginTop: 2 }}>
                This week: {credits.usedWeek} of {credits.weeklyLimit} used
              </Text>
            </View>

            {/* Saved places */}
            <View>
              <SectionTitle>Saved places</SectionTitle>
              {saved.length === 0 ? (
                <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, lineHeight: 19 }}>
                  Tap the heart on any venue to save it here.
                </Text>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 12 }}
                >
                  {saved.map((entry) => (
                    <Pressable
                      key={entry.slug}
                      onPress={() => { tapHaptic().catch(() => {}); router.push(`/restaurant/${entry.slug}`); }}
                      style={{ width: 108 }}
                    >
                      <View style={{
                        width: 108, height: 96,
                        borderRadius: RADIUS.soft,
                        overflow: "hidden",
                        backgroundColor: placeholderColor(entry.slug),
                      }}>
                        <Image
                          source={venueImageSource(savedImages[entry.slug])}
                          style={{ width: "100%", height: "100%" }}
                          contentFit="cover"
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{ fontFamily: sans, fontSize: 11, fontWeight: "600", color: colors.textPrimary, textAlign: "center", marginTop: 7 }}
                      >
                        {entry.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* Vibe insights */}
            <View>
              <SectionTitle>Vibe insights</SectionTitle>
              <SoftCard contentStyle={{ padding: 0, overflow: "hidden" }}>
                {vibeLoading ? (
                  <View style={{ padding: 24, alignItems: "center" }}>
                    <ShimmerSkeleton width={220} height={220} radius={12} />
                  </View>
                ) : vibeScores === null ? (
                  <View style={{ padding: 32, alignItems: "center" }}>
                    <Brain size={28} color={colors.border} style={{ marginBottom: 10 }} />
                    <Text style={{ fontFamily: serif, fontSize: 15, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>
                      No taste map yet
                    </Text>
                    <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, textAlign: "center", lineHeight: 18 }}>
                      Log visits or save spots to see your vibe profile.
                    </Text>
                  </View>
                ) : (
                  <View style={{ padding: 24, alignItems: "center" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 18, alignSelf: "flex-start" }}>
                      <Brain size={15} color={colors.textSecondary} />
                      <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.5 }}>
                        Taste map ({vibeVisitCount} {vibeVisitCount === 1 ? "venue" : "venues"})
                      </Text>
                    </View>
                    <Svg width={220} height={220} viewBox="0 0 200 200">
                      <G opacity={0.2}>
                        <Polygon points="100,20 176,75 147,164 53,164 24,75" fill="none" stroke={colors.textPrimary} strokeWidth="0.5" />
                        <Polygon points="100,60 138,87.5 123.5,132 76.5,132 62,87.5" fill="none" stroke={colors.textPrimary} strokeWidth="0.5" />
                        <Polygon points="100,80 119,93.75 111.75,116 88.25,116 81,93.75" fill="none" stroke={colors.textPrimary} strokeWidth="0.5" />
                        <Line x1="100" y1="100" x2="100" y2="20" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                        <Line x1="100" y1="100" x2="176" y2="75" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                        <Line x1="100" y1="100" x2="147" y2="164" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                        <Line x1="100" y1="100" x2="53" y2="164" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                        <Line x1="100" y1="100" x2="24" y2="75" stroke={colors.textPrimary} strokeWidth="0.5" strokeDasharray="3,3" />
                      </G>
                      <Polygon
                        points={radarPoints(vibeScores)}
                        fill={`${colors.accent}18`}
                        stroke={colors.accent}
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                      {vibeScores.map((score, i) => {
                        const { x, y } = radarCoord(score, i);
                        return (
                          <Circle
                            key={i}
                            cx={x}
                            cy={y}
                            r={score > 0.05 ? 4 : 2}
                            fill={colors.accent}
                          />
                        );
                      })}
                      <SvgText x="100" y="12" textAnchor="middle" fontSize="7" fill={colors.textSecondary}>Chill</SvgText>
                      <SvgText x="182" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary}>Party</SvgText>
                      <SvgText x="148" y="178" textAnchor="middle" fontSize="7" fill={colors.textSecondary}>Dining</SvgText>
                      <SvgText x="52" y="178" textAnchor="middle" fontSize="7" fill={colors.textSecondary}>Views</SvgText>
                      <SvgText x="4" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary}>Street</SvgText>
                    </Svg>
                  </View>
                )}
              </SoftCard>
            </View>

            {/* My plans */}
            <View>
              <SectionTitle>My plans</SectionTitle>
              {plansLoading ? (
                <SoftCard contentStyle={{ gap: 12 }}>
                  <ShimmerSkeleton height={72} radius={RADIUS.soft} />
                  <ShimmerSkeleton height={72} radius={RADIUS.soft} />
                  <ShimmerSkeleton height={72} radius={RADIUS.soft} />
                </SoftCard>
              ) : plans.length === 0 ? (
                <SoftCard contentStyle={{ alignItems: "center", padding: 32 }}>
                  <CheckCircle2 size={28} color={colors.border} style={{ marginBottom: 10 }} />
                  <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: colors.textSecondary, marginBottom: 4 }}>
                    No saved plans yet
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 }}>
                    Save a generated itinerary and it will live here.
                  </Text>
                </SoftCard>
              ) : (
                <View style={{ gap: 12 }}>
                  {plans.map((plan) => (
                    <SoftCard key={plan.id} contentStyle={{ padding: 16 }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: sans, fontSize: 10.5, fontWeight: "700", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.6 }}>
                            {plan.completed_at ? "Completed plan" : "Active plan"}
                          </Text>
                          <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "600", color: colors.textPrimary, marginTop: 4 }}>
                            {plan.title}
                          </Text>
                          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 5 }}>
                            ${plan.total_estimated_spend.toFixed(2)} · {plan.people === 1 ? "1 person" : `${plan.people} people`} · {plan.stops} stop{plan.stops === 1 ? "" : "s"}
                          </Text>
                        </View>
                        <View style={{
                          borderRadius: RADIUS.pill,
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          alignSelf: "flex-start",
                          backgroundColor: plan.completed_at ? `${colors.accent}18` : colors.background,
                        }}>
                          <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: plan.completed_at ? colors.accent : colors.textSecondary }}>
                            {plan.completed_at ? "Done" : "Saved"}
                          </Text>
                        </View>
                      </View>
                      <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                        <Pressable
                          onPress={() => { tapHaptic().catch(() => {}); router.push(`/shared-plan/${plan.share_token}` as any); }}
                          style={{ flex: 1, borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border, paddingVertical: 9, alignItems: "center" }}
                        >
                          <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textPrimary }}>Open</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => { tapHaptic().catch(() => {}); router.push({ pathname: "/plan", params: asRouteParams(plan.input_params) }); }}
                          style={{ flex: 1, borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border, paddingVertical: 9, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 6 }}
                        >
                          <RefreshCw size={11} color={colors.textPrimary} />
                          <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textPrimary }}>Regen</Text>
                        </Pressable>
                        <Pressable
                          onPress={async () => {
                            tapHaptic().catch(() => {});
                            await openShareSheet(plan.title, buildShareUrl(`/shared-plan/${plan.share_token}`));
                            if (user?.id === plan.user_id) await trackSharedPlan(plan.id, plan.share_token).catch(() => {});
                          }}
                          style={{
                            flex: 1,
                            borderRadius: RADIUS.soft,
                            backgroundColor: colors.accent,
                            paddingVertical: 9,
                            alignItems: "center",
                            flexDirection: "row",
                            justifyContent: "center",
                            gap: 6,
                            ...SOFT_SHADOW_SM,
                            shadowColor: colors.accent,
                            shadowOpacity: 0.3,
                          }}
                        >
                          <Share2 size={11} color="#FFFFFF" />
                          <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>Share</Text>
                        </Pressable>
                      </View>
                    </SoftCard>
                  ))}
                </View>
              )}
            </View>

            {/* Venue portal. Shown to everyone, not just confirmed owners: this
                is the only in-app door to the claim flow, so gating it on
                already having a claim would hide it from exactly the people who
                need it. Nothing leaks — /venue lists only venues owns_venue()
                grants, so a diner who taps through sees an empty state. */}
            <Pressable
              onPress={() => { tapHaptic().catch(() => {}); router.push("/venue" as any); }}
              style={{ borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 }}
            >
              <Store size={14} color={colors.textSecondary} />
              <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textSecondary }}>
                Own a venue? Manage it here
              </Text>
            </Pressable>

            {/* Sign out */}
            <Pressable
              onPress={() => { tapHaptic().catch(() => {}); signOut(); }}
              style={{ borderRadius: RADIUS.soft, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 }}
            >
              <LogOut size={14} color={colors.textSecondary} />
              <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textSecondary }}>Sign out</Text>
            </Pressable>
          </>
        ) : (
          <SoftCard contentStyle={{ alignItems: "center", padding: 32 }}>
            <View style={{ width: 56, height: 56, borderRadius: RADIUS.soft, backgroundColor: `${colors.accent}14`, alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
              <LogIn size={22} color={colors.accent} />
            </View>
            <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: "600", color: colors.textPrimary, marginBottom: 8 }}>
              Join the guide
            </Text>
            <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19, marginBottom: 20 }}>
              Sign in to save spots, unlock member features, and build your vibe portfolio.
            </Text>
            <Pressable
              onPress={() => { tapHaptic().catch(() => {}); router.push("/(auth)/sign-in" as any); }}
              style={{
                borderRadius: RADIUS.xl,
                backgroundColor: colors.accent,
                paddingHorizontal: 24,
                paddingVertical: 13,
                width: "100%",
                alignItems: "center",
                ...SOFT_SHADOW_SM,
                shadowColor: colors.accent,
                shadowOpacity: 0.35,
              }}
            >
              <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>Sign in</Text>
            </Pressable>
          </SoftCard>
        )}
      </View>
      </DesktopContainer>
    </ScrollView>
  );
}

import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import {
  Settings,
  Zap,
  Brain,
  Flame,
  LogIn,
  Heart,
  ChevronRight,
  Share2,
  RefreshCw,
  CheckCircle2,
  Trophy,
  LogOut,
} from "lucide-react-native";
import { useState, useEffect, useCallback } from "react";
import { Image } from "expo-image";
import Svg, { Polygon, Circle, Line, G, Text as SvgText } from "react-native-svg";
import { useAuth } from "@/context/AuthContext";
import { getSaved } from "@/lib/favourites";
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
import { useSubscription } from "@/context/SubscriptionContext";
import { SoftCard } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";

interface SavedEntry {
  slug: string;
  name: string;
  savedAt: string;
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

export default function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user, authLoading, signInWithGoogle, signOut } = useAuth();
  const { tierBadge, subscription } = useSubscription();
  const [saved, setSaved] = useState<SavedEntry[]>([]);
  const [plans, setPlans] = useState<SavedPlanRecord[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [summary, setSummary] = useState<GamificationSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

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
    setSummaryLoading(true);
    try { setSummary(await getGamificationSummary()); } catch { setSummary(null); } finally { setSummaryLoading(false); }
  }, [user]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try { setLeaderboard(await getMonthlyLeaderboard(8)); } catch { setLeaderboard([]); } finally { setLeaderboardLoading(false); }
  }, []);

  useEffect(() => {
    loadSaved();
    loadPlans();
    loadSummary();
    loadLeaderboard();
  }, [loadLeaderboard, loadPlans, loadSaved, loadSummary]);

  const refreshProfile = useCallback(async () => {
    setRefreshing(true);
    try { await Promise.all([loadSaved(), loadPlans(), loadSummary(), loadLeaderboard()]); } finally { setRefreshing(false); }
  }, [loadLeaderboard, loadPlans, loadSaved, loadSummary]);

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

  const tierColor =
    subscription.tier === "vibe_pass" ? "#8B5CF6"
    : subscription.tier === "spot_partner" ? "#059669"
    : "#D97706";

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
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 60, paddingBottom: 24 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.accent, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 4 }}>
            Your profile
          </Text>
          <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.5 }}>
            Your story
          </Text>
        </View>
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.push("/settings"); }}
          style={{
            width: 42,
            height: 42,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            ...SOFT_SHADOW_SM,
          }}
        >
          <Settings size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 28 }}>
        {/* Identity card */}
        <View>
          {authLoading ? (
            <SoftCard contentStyle={{ padding: 24 }}>
              <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
                <ShimmerSkeleton width={80} height={80} radius={RADIUS.soft} />
                <View style={{ flex: 1, gap: 10 }}>
                  <ShimmerSkeleton width="68%" height={18} radius={8} />
                  <ShimmerSkeleton width="44%" height={12} radius={8} />
                  <ShimmerSkeleton width={140} height={28} radius={RADIUS.soft} />
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 12, marginTop: 20 }}>
                <ShimmerSkeleton width="31%" height={52} radius={RADIUS.soft} />
                <ShimmerSkeleton width="31%" height={52} radius={RADIUS.soft} />
                <ShimmerSkeleton width="31%" height={52} radius={RADIUS.soft} />
              </View>
            </SoftCard>
          ) : user ? (
            <SoftCard contentStyle={{ padding: 20 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                {/* Avatar */}
                <View style={{ width: 76, height: 76, borderRadius: RADIUS.soft, overflow: "hidden", backgroundColor: colors.background }}>
                  <Image
                    source={{
                      uri: user.user_metadata?.avatar_url ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(user.user_metadata?.full_name ?? "U")}&background=f4f1ea&color=2E2A24&bold=true`,
                    }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                  />
                </View>
                {/* Info */}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary }} numberOfLines={1}>
                    {user.user_metadata?.full_name ?? "User"}
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                    @{user.email?.split("@")[0] ?? "user"}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, borderRadius: RADIUS.pill, backgroundColor: `${colors.accent}18`, paddingHorizontal: 8, paddingVertical: 4 }}>
                      <Zap size={10} color={colors.accent} />
                      <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: colors.accent }}>
                        {(summary?.title ?? "Harare Connoisseur")}
                      </Text>
                    </View>
                    {tierBadge && (
                      <View style={{ borderRadius: RADIUS.pill, borderWidth: 1, borderColor: tierColor, paddingHorizontal: 7, paddingVertical: 3 }}>
                        <Text style={{ fontFamily: sans, fontSize: 9, fontWeight: "700", color: tierColor }}>{tierBadge}</Text>
                      </View>
                    )}
                  </View>
                  {subscription.creditBalance > 0 ? (
                    <View style={{ marginTop: 8, alignSelf: "flex-start", borderRadius: RADIUS.pill, backgroundColor: `${colors.accent}14`, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: colors.accent }}>
                        {subscription.creditBalance} AI credits
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* XP bar */}
              <View style={{ marginTop: 18 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                  <Text style={{ fontFamily: sans, fontSize: 10.5, color: colors.textSecondary }}>XP to next level</Text>
                  <Text style={{ fontFamily: sans, fontSize: 10.5, color: colors.textSecondary }}>
                    {summary?.totalXp ?? 0} / {summary?.nextLevelXp ?? 120}
                  </Text>
                </View>
                <View style={{ height: 6, borderRadius: RADIUS.pill, backgroundColor: colors.border, overflow: "hidden" }}>
                  <View
                    style={{
                      width: `${Math.max(4, Math.round((summary?.progressToNext ?? 0) * 100))}%`,
                      height: "100%",
                      borderRadius: RADIUS.pill,
                      backgroundColor: colors.accent,
                    }}
                  />
                </View>
              </View>

              {/* Stats row */}
              <View style={{ flexDirection: "row", marginTop: 20, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.border, justifyContent: "space-around" }}>
                {[
                  { label: "Level", value: `${summary?.level ?? 1}` },
                  { label: "XP", value: `${summary?.totalXp ?? 0}` },
                  { label: "Streak", value: `${summary?.streakWeeks ?? 0}` },
                ].map((stat, i) => (
                  <View key={stat.label} style={{ alignItems: "center", flex: 1, borderLeftWidth: i > 0 ? 1 : 0, borderLeftColor: colors.border }}>
                    <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary }}>{stat.value}</Text>
                    <Text style={{ fontFamily: sans, fontSize: 10.5, color: colors.textSecondary, marginTop: 3 }}>{stat.label}</Text>
                  </View>
                ))}
              </View>

              <Pressable
                onPress={() => { tapHaptic().catch(() => {}); signOut(); }}
                style={{
                  marginTop: 16,
                  borderRadius: RADIUS.soft,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingVertical: 10,
                  alignItems: "center",
                  flexDirection: "row",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <LogOut size={14} color={colors.textSecondary} />
                <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textSecondary }}>Sign out</Text>
              </Pressable>
            </SoftCard>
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
                onPress={() => { tapHaptic().catch(() => {}); signInWithGoogle(); }}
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
                <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>Sign in with Google</Text>
              </Pressable>
            </SoftCard>
          )}
        </View>

        {/* Loyalty */}
        <View>
          <SectionTitle>Loyalty</SectionTitle>
          {summaryLoading ? (
            <SoftCard contentStyle={{ gap: 12 }}>
              <ShimmerSkeleton height={80} radius={RADIUS.soft} />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <ShimmerSkeleton width="31%" height={56} radius={RADIUS.soft} />
                <ShimmerSkeleton width="31%" height={56} radius={RADIUS.soft} />
                <ShimmerSkeleton width="31%" height={56} radius={RADIUS.soft} />
              </View>
            </SoftCard>
          ) : user && summary ? (
            <SoftCard contentStyle={{ padding: 0 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {[
                  { label: "This month", value: `${summary.monthlyXp} XP` },
                  { label: "Reviews", value: String(summary.counts.reviews) },
                  { label: "Visits", value: String(summary.counts.visits) },
                  { label: "Saved", value: String(summary.counts.savedSpots) },
                  { label: "Shares", value: String(summary.counts.sharedPlans) },
                  { label: "Completed", value: String(plans.filter((p) => !!p.completed_at).length) },
                ].map((stat, i) => (
                  <View
                    key={stat.label}
                    style={{
                      width: "33.33%",
                      padding: 14,
                      borderRightWidth: (i % 3) < 2 ? 1 : 0,
                      borderBottomWidth: i < 3 ? 1 : 0,
                      borderColor: colors.border,
                    }}
                  >
                    <Text style={{ fontFamily: sans, fontSize: 10, color: colors.textSecondary, marginBottom: 5 }}>{stat.label}</Text>
                    <Text style={{ fontFamily: serif, fontSize: 19, fontWeight: "600", color: colors.textPrimary }}>{stat.value}</Text>
                  </View>
                ))}
              </View>
            </SoftCard>
          ) : (
            <SoftCard contentStyle={{ alignItems: "center", padding: 24 }}>
              <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 }}>
                Sign in to turn your reviews, visits, saves, and shared plans into XP and streaks.
              </Text>
            </SoftCard>
          )}
        </View>

        {/* Badges */}
        <View>
          <SectionTitle>Badges</SectionTitle>
          {summaryLoading ? (
            <SoftCard contentStyle={{ gap: 10 }}>
              <ShimmerSkeleton height={56} radius={RADIUS.soft} />
              <ShimmerSkeleton height={56} radius={RADIUS.soft} />
            </SoftCard>
          ) : summary?.badges?.length ? (
            <View style={{ gap: 10 }}>
              {summary.badges.map((badge) => (
                <SoftCard key={badge.id} contentStyle={{ padding: 14 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                    <View style={{ width: 42, height: 42, borderRadius: RADIUS.soft, backgroundColor: `${colors.accent}18`, alignItems: "center", justifyContent: "center" }}>
                      <Trophy size={18} color={colors.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: colors.textPrimary }}>{badge.badge_name}</Text>
                      <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 3, lineHeight: 17 }}>{badge.description}</Text>
                    </View>
                  </View>
                </SoftCard>
              ))}
            </View>
          ) : (
            <SoftCard contentStyle={{ alignItems: "center", padding: 24 }}>
              <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 }}>
                Your first badges unlock after reviews, visits, and a few completed routes.
              </Text>
            </SoftCard>
          )}
        </View>

        {/* Leaderboard */}
        <View>
          <SectionTitle>Leaderboard</SectionTitle>
          {leaderboardLoading ? (
            <SoftCard contentStyle={{ gap: 10 }}>
              <ShimmerSkeleton height={50} radius={RADIUS.soft} />
              <ShimmerSkeleton height={50} radius={RADIUS.soft} />
              <ShimmerSkeleton height={50} radius={RADIUS.soft} />
            </SoftCard>
          ) : leaderboard.length === 0 ? (
            <SoftCard contentStyle={{ alignItems: "center", padding: 24 }}>
              <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 }}>
                No monthly leaderboard entries yet.
              </Text>
            </SoftCard>
          ) : (
            <SoftCard contentStyle={{ padding: 0 }}>
              {leaderboard.map((entry, index) => (
                <View
                  key={entry.user_id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingHorizontal: 16,
                    paddingVertical: 13,
                    borderBottomWidth: index === leaderboard.length - 1 ? 0 : 1,
                    borderBottomColor: colors.border,
                    backgroundColor: user?.id === entry.user_id ? `${colors.accent}0a` : "transparent",
                  }}
                >
                  <View style={{ width: 30, height: 30, borderRadius: RADIUS.soft, backgroundColor: entry.rank <= 3 ? `${colors.accent}18` : colors.background, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: entry.rank <= 3 ? colors.accent : colors.textSecondary }}>
                      #{entry.rank}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: colors.textPrimary }}>{entry.full_name}</Text>
                    <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                      {entry.xp} XP · {entry.visits} visits · {entry.badges} badges
                    </Text>
                  </View>
                  {entry.rank === 1 ? <Flame size={16} color={colors.accent} /> : null}
                </View>
              ))}
            </SoftCard>
          )}
        </View>

        {/* Vibe Insights */}
        <View>
          <SectionTitle>Vibe insights</SectionTitle>
          <SoftCard contentStyle={{ padding: 0, overflow: "hidden" }}>
            <View style={{ padding: 24, alignItems: "center" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 18, alignSelf: "flex-start" }}>
                <Brain size={15} color={colors.textSecondary} />
                <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.5 }}>
                  Taste map (30 visits)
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
                <Polygon points="100,30 150,83 135,148 65,148 30,77" fill={`${colors.accent}12`} stroke={colors.accent} strokeWidth="1.5" />
                <Circle cx="100" cy="30" r="4" fill={colors.accent} />
                <Circle cx="150" cy="83" r="4" fill={colors.accent} />
                <Circle cx="135" cy="148" r="4" fill={colors.accent} />
                <Circle cx="65" cy="148" r="4" fill={colors.accent} />
                <Circle cx="30" cy="77" r="4" fill={colors.accent} />
                <SvgText x="100" y="12" textAnchor="middle" fontSize="7" fill={colors.textSecondary}>Chill</SvgText>
                <SvgText x="182" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary}>Party</SvgText>
                <SvgText x="148" y="178" textAnchor="middle" fontSize="7" fill={colors.textSecondary}>Dining</SvgText>
                <SvgText x="52" y="178" textAnchor="middle" fontSize="7" fill={colors.textSecondary}>Views</SvgText>
                <SvgText x="4" y="74" textAnchor="start" fontSize="7" fill={colors.textSecondary}>Street</SvgText>
              </Svg>
            </View>
          </SoftCard>
        </View>

        {/* Saved spots */}
        <View>
          <SectionTitle>Saved spots</SectionTitle>
          {saved.length === 0 ? (
            <SoftCard contentStyle={{ alignItems: "center", padding: 32 }}>
              <Heart size={28} color={colors.border} style={{ marginBottom: 10 }} />
              <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: colors.textSecondary, marginBottom: 4 }}>
                No saved spots yet
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 }}>
                Tap the heart on any restaurant to save it.
              </Text>
            </SoftCard>
          ) : (
            <SoftCard contentStyle={{ padding: 0, overflow: "hidden" }}>
              {saved.map((entry, idx) => (
                <Pressable
                  key={entry.slug}
                  onPress={() => router.push(`/restaurant/${entry.slug}`)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 16,
                    paddingVertical: 13,
                    borderBottomWidth: idx < saved.length - 1 ? 1 : 0,
                    borderBottomColor: colors.border,
                  }}
                >
                  <Heart size={12} color={colors.accent} fill={colors.accent} style={{ marginRight: 12 }} />
                  <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "600", color: colors.textPrimary, flex: 1 }} numberOfLines={1}>
                    {entry.name}
                  </Text>
                  <ChevronRight size={14} color={colors.textSecondary} />
                </Pressable>
              ))}
            </SoftCard>
          )}
        </View>

        {/* My Plans */}
        <View>
          <SectionTitle>My plans</SectionTitle>
          {!user ? (
            <SoftCard contentStyle={{ alignItems: "center", padding: 24 }}>
              <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 }}>
                Sign in to sync saved routes, share links, and completion history.
              </Text>
            </SoftCard>
          ) : plansLoading ? (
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
                    <View
                      style={{
                        borderRadius: RADIUS.pill,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        alignSelf: "flex-start",
                        backgroundColor: plan.completed_at ? `${colors.accent}18` : colors.background,
                      }}
                    >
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
      </View>
    </ScrollView>
  );
}

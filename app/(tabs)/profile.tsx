import {
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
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
import Svg, {
  Polygon,
  Circle,
  Line,
  G,
  Text as SvgText,
} from "react-native-svg";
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
import { BrandedRefreshBanner } from "@/components/BrandedRefreshBanner";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { tapHaptic } from "@/lib/haptics";
import { useSubscription } from "@/context/SubscriptionContext";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});
// We omit fontFamily for data text to fall back to SF Pro / Roboto natively.

interface SavedEntry {
  slug: string;
  name: string;
  savedAt: string;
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
    try {
      const rows = await getSaved();
      setSaved(rows);
    } catch {
      setSaved([]);
    }
  }, []);

  const loadPlans = useCallback(async () => {
    if (!user) {
      setPlans([]);
      return;
    }

    setPlansLoading(true);
    try {
      const rows = await listMySavedPlans();
      setPlans(rows);
    } catch {
      setPlans([]);
    } finally {
      setPlansLoading(false);
    }
  }, [user]);

  const loadSummary = useCallback(async () => {
    if (!user) {
      setSummary(null);
      return;
    }

    setSummaryLoading(true);
    try {
      const next = await getGamificationSummary();
      setSummary(next);
    } catch {
      setSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  }, [user]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try {
      const rows = await getMonthlyLeaderboard(8);
      setLeaderboard(rows);
    } catch {
      setLeaderboard([]);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSaved();
    loadPlans();
    loadSummary();
    loadLeaderboard();
  }, [loadLeaderboard, loadPlans, loadSaved, loadSummary]);

  const refreshProfile = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadSaved(),
        loadPlans(),
        loadSummary(),
        loadLeaderboard(),
      ]);
    } finally {
      setRefreshing(false);
    }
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

  const Card = ({ children, style }: any) => (
    <View
      style={[
        {
          backgroundColor: colors.background,
          padding: 20,
          borderWidth: 1,
          borderColor: colors.textPrimary,
          shadowColor: colors.textPrimary,
          shadowOffset: { width: 4, height: 4 },
          shadowOpacity: 1,
          shadowRadius: 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refreshProfile}
          tintColor={colors.textPrimary}
          colors={[colors.textPrimary]}
          progressBackgroundColor={colors.background}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <BrandedRefreshBanner active={refreshing} />
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 20,
          paddingTop: 60,
          paddingBottom: 20,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              letterSpacing: 3,
              textTransform: "uppercase",
              marginBottom: 4,
            }}
          >
            // user
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 24,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            PROFILE_
          </Text>
        </View>
        <Pressable
          onPress={() => {
            tapHaptic().catch(() => {});
            router.push("/settings");
          }}
          style={{
            width: 40,
            height: 40,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.background,
            shadowColor: colors.textPrimary,
            shadowOffset: { width: 2, height: 2 },
            shadowOpacity: 1,
            shadowRadius: 0,
          }}
        >
          <Settings size={18} color={colors.textPrimary} />
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 24 }}>
        {/* IDENTITY */}
        <View>
          {authLoading ? (
            <Card style={{ padding: 24 }}>
              <View
                style={{ flexDirection: "row", gap: 16, alignItems: "center" }}
              >
                <ShimmerSkeleton width={80} height={80} radius={8} />
                <View style={{ flex: 1, gap: 10 }}>
                  <ShimmerSkeleton width="68%" height={18} radius={8} />
                  <ShimmerSkeleton width="44%" height={12} radius={8} />
                  <ShimmerSkeleton width={140} height={28} radius={10} />
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 12, marginTop: 20 }}>
                <ShimmerSkeleton width="31%" height={52} radius={10} />
                <ShimmerSkeleton width="31%" height={52} radius={10} />
                <ShimmerSkeleton width="31%" height={52} radius={10} />
              </View>
            </Card>
          ) : user ? (
            <Card>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 20 }}
              >
                {/* Avatar */}
                <View
                  style={{
                    width: 80,
                    height: 80,
                    overflow: "hidden",
                    borderWidth: 2,
                    borderColor: colors.textPrimary,
                    backgroundColor: colors.background,
                  }}
                >
                  <Image
                    source={{
                      uri:
                        user.user_metadata?.avatar_url ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(user.user_metadata?.full_name ?? "U")}&background=ffffff&color=000000&bold=true`,
                    }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                  />
                </View>
                {/* Info */}
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 18,
                      fontWeight: "900",
                      color: colors.textPrimary,
                      textTransform: "uppercase",
                    }}
                    numberOfLines={1}
                  >
                    {user.user_metadata?.full_name ?? "User"}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: colors.textSecondary,
                      marginTop: 2,
                    }}
                  >
                    @{user.email?.split("@")[0] ?? "user"}
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      marginTop: 10,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        backgroundColor: colors.textPrimary,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                      }}
                    >
                      <Zap size={10} color={colors.background} />
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 9,
                          fontWeight: "900",
                          color: colors.background,
                          letterSpacing: 1,
                        }}
                      >
                        {(summary?.title ?? "Harare Connoisseur").toUpperCase()}
                      </Text>
                    </View>
                    {tierBadge && (
                      <View
                        style={{
                          borderWidth: 1,
                          borderColor: subscription.tier === "vibe_pass" ? "#8B5CF6" : subscription.tier === "spot_partner" ? "#059669" : "#D97706",
                          backgroundColor: subscription.tier === "vibe_pass" ? "#8B5CF610" : subscription.tier === "spot_partner" ? "#05966910" : "#D9770610",
                          paddingHorizontal: 6,
                          paddingVertical: 3,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 8,
                            fontWeight: "900",
                            color: subscription.tier === "vibe_pass" ? "#8B5CF6" : subscription.tier === "spot_partner" ? "#059669" : "#D97706",
                            letterSpacing: 1,
                          }}
                        >
                          {tierBadge}
                        </Text>
                      </View>
                    )}
                  </View>
                  {subscription.creditBalance > 0 ? (
                    <View
                      style={{
                        marginTop: 10,
                        alignSelf: "flex-start",
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 8,
                          fontWeight: "900",
                          color: colors.textPrimary,
                          letterSpacing: 1,
                        }}
                      >
                        {subscription.creditBalance} AI CREDITS
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <View style={{ marginTop: 18 }}>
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
                      fontSize: 9,
                      color: colors.textSecondary,
                      letterSpacing: 2,
                    }}
                  >
                    XP TO NEXT LEVEL
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    {summary?.totalXp ?? 0} / {summary?.nextLevelXp ?? 120}
                  </Text>
                </View>
                <View
                  style={{
                    height: 10,
                    borderWidth: 1,
                    borderColor: colors.textPrimary,
                    backgroundColor: colors.background,
                  }}
                >
                  <View
                    style={{
                      width: `${Math.max(8, Math.round((summary?.progressToNext ?? 0) * 100))}%`,
                      height: "100%",
                      backgroundColor: colors.textPrimary,
                    }}
                  />
                </View>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  marginTop: 24,
                  paddingTop: 20,
                  borderTopWidth: 1,
                  borderTopColor: colors.textPrimary,
                  justifyContent: "space-around",
                }}
              >
                <View style={{ alignItems: "center" }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 22,
                      fontWeight: "900",
                      color: colors.textPrimary,
                    }}
                  >
                    LVL {summary?.level ?? 1}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: colors.textSecondary,
                      letterSpacing: 1,
                      marginTop: 4,
                    }}
                  >
                    LEVEL
                  </Text>
                </View>
                <View
                  style={{ width: 1, backgroundColor: colors.textPrimary }}
                />
                <View style={{ alignItems: "center" }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 22,
                      fontWeight: "900",
                      color: colors.textPrimary,
                    }}
                  >
                    {summary?.totalXp ?? 0}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: colors.textSecondary,
                      letterSpacing: 1,
                      marginTop: 4,
                    }}
                  >
                    XP
                  </Text>
                </View>
                <View
                  style={{ width: 1, backgroundColor: colors.textPrimary }}
                />
                <View style={{ alignItems: "center" }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 22,
                      fontWeight: "900",
                      color: colors.textPrimary,
                    }}
                  >
                    {summary?.streakWeeks ?? 0}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: colors.textSecondary,
                      letterSpacing: 1,
                      marginTop: 4,
                    }}
                  >
                    STREAK
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => {
                  tapHaptic().catch(() => {});
                  signOut();
                }}
                style={{
                  marginTop: 18,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  paddingVertical: 10,
                  alignItems: "center",
                  flexDirection: "row",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <LogOut size={14} color={colors.textPrimary} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    letterSpacing: 1,
                  }}
                >
                  SIGN OUT
                </Text>
              </Pressable>
            </Card>
          ) : (
            <Card style={{ alignItems: "center", padding: 32 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  backgroundColor: colors.background,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 16,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                }}
              >
                <LogIn size={24} color={colors.textPrimary} />
              </View>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 16,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                  marginBottom: 8,
                }}
              >
                JOIN THE GUIDE
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 16,
                  marginBottom: 20,
                }}
              >
                SIGN IN TO SAVE SPOTS, UNLOCK MEMBER FEATURES, AND BUILD YOUR
                VIBE PORTFOLIO.
              </Text>
              <Pressable
                onPress={() => {
                  tapHaptic().catch(() => {});
                  signInWithGoogle();
                }}
                style={{
                  backgroundColor: colors.textPrimary,
                  paddingHorizontal: 24,
                  paddingVertical: 12,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  width: "100%",
                  justifyContent: "center",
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
                  [ SIGN IN WITH GOOGLE ]
                </Text>
              </Pressable>
            </Card>
          )}
        </View>

        <View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 16,
            }}
          >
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
              LOYALTY_
            </Text>
            <View
              style={{ flex: 1, height: 1, backgroundColor: colors.border }}
            />
          </View>

          {summaryLoading ? (
            <Card style={{ gap: 12 }}>
              <ShimmerSkeleton height={84} radius={12} />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <ShimmerSkeleton width="31%" height={58} radius={12} />
                <ShimmerSkeleton width="31%" height={58} radius={12} />
                <ShimmerSkeleton width="31%" height={58} radius={12} />
              </View>
            </Card>
          ) : user && summary ? (
            <Card>
              <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
                <View
                  style={{
                    flex: 1,
                    minWidth: "30%",
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    THIS MONTH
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
                    {summary.monthlyXp} XP
                  </Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    minWidth: "30%",
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    REVIEWS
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
                    {summary.counts.reviews}
                  </Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    minWidth: "30%",
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    VISITS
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
                    {summary.counts.visits}
                  </Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    minWidth: "30%",
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    SAVED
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
                    {summary.counts.savedSpots}
                  </Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    minWidth: "30%",
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    SHARES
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
                    {summary.counts.sharedPlans}
                  </Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    minWidth: "30%",
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      color: colors.textSecondary,
                    }}
                  >
                    COMPLETED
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
                    {plans.filter((plan) => !!plan.completed_at).length}
                  </Text>
                </View>
              </View>
            </Card>
          ) : (
            <Card style={{ alignItems: "center", padding: 24 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 18,
                }}
              >
                Sign in to turn your reviews, visits, saves, and shared plans
                into XP and streaks.
              </Text>
            </Card>
          )}
        </View>

        <View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 16,
            }}
          >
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
              BADGES_
            </Text>
            <View
              style={{ flex: 1, height: 1, backgroundColor: colors.border }}
            />
          </View>

          {summaryLoading ? (
            <Card style={{ gap: 10 }}>
              <ShimmerSkeleton height={58} radius={12} />
              <ShimmerSkeleton height={58} radius={12} />
            </Card>
          ) : summary?.badges?.length ? (
            <View style={{ gap: 12 }}>
              {summary.badges.map((badge) => (
                <Card key={badge.id} style={{ padding: 14 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: colors.textPrimary,
                      }}
                    >
                      <Trophy size={16} color={colors.background} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 12,
                          fontWeight: "900",
                          color: colors.textPrimary,
                          textTransform: "uppercase",
                        }}
                      >
                        {badge.badge_name}
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          lineHeight: 17,
                          color: colors.textSecondary,
                          marginTop: 4,
                        }}
                      >
                        {badge.description}
                      </Text>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          ) : (
            <Card style={{ alignItems: "center", padding: 24 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 18,
                }}
              >
                Your first badges unlock after reviews, visits, and a few
                completed routes.
              </Text>
            </Card>
          )}
        </View>

        <View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 16,
            }}
          >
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
              LEADERBOARD_
            </Text>
            <View
              style={{ flex: 1, height: 1, backgroundColor: colors.border }}
            />
          </View>

          {leaderboardLoading ? (
            <Card style={{ gap: 10 }}>
              <ShimmerSkeleton height={52} radius={12} />
              <ShimmerSkeleton height={52} radius={12} />
              <ShimmerSkeleton height={52} radius={12} />
            </Card>
          ) : leaderboard.length === 0 ? (
            <Card style={{ alignItems: "center", padding: 24 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 18,
                }}
              >
                No monthly leaderboard entries yet. Apply the latest migration
                if this should already be live.
              </Text>
            </Card>
          ) : (
            <Card style={{ padding: 0 }}>
              {leaderboard.map((entry, index) => (
                <View
                  key={entry.user_id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                    borderBottomWidth: index === leaderboard.length - 1 ? 0 : 1,
                    borderBottomColor: colors.border,
                    backgroundColor:
                      user?.id === entry.user_id
                        ? colors.surface
                        : colors.background,
                  }}
                >
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderWidth: 1,
                      borderColor: colors.textPrimary,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        fontWeight: "900",
                        color: colors.textPrimary,
                      }}
                    >
                      #{entry.rank}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 11,
                        fontWeight: "900",
                        color: colors.textPrimary,
                        textTransform: "uppercase",
                      }}
                    >
                      {entry.full_name}
                    </Text>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 9,
                        color: colors.textSecondary,
                        marginTop: 4,
                      }}
                    >
                      {entry.xp} XP · {entry.visits} visits · {entry.badges}{" "}
                      badges
                    </Text>
                  </View>
                  {entry.rank === 1 ? (
                    <Flame size={16} color={colors.textPrimary} />
                  ) : null}
                </View>
              ))}
            </Card>
          )}
        </View>

        {/* VIBE INSIGHTS (TASTE MAP) */}
        <View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 16,
            }}
          >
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
              VIBE INSIGHTS_
            </Text>
            <View
              style={{ flex: 1, height: 1, backgroundColor: colors.border }}
            />
          </View>

          <Card style={{ padding: 0, overflow: "hidden" }}>
            {/* Radar Chart Section */}
            <View style={{ padding: 24, alignItems: "center" }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 20,
                  alignSelf: "flex-start",
                }}
              >
                <Brain size={16} color={colors.textSecondary} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    fontWeight: "900",
                    color: colors.textSecondary,
                    letterSpacing: 2,
                  }}
                >
                  TASTE MAP (30 VISITS)
                </Text>
              </View>
              <Svg width={220} height={220} viewBox="0 0 200 200">
                <G opacity={0.25}>
                  <Polygon
                    points="100,20 176,75 147,164 53,164 24,75"
                    fill="none"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                  />
                  <Polygon
                    points="100,60 138,87.5 123.5,132 76.5,132 62,87.5"
                    fill="none"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                  />
                  <Polygon
                    points="100,80 119,93.75 111.75,116 88.25,116 81,93.75"
                    fill="none"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                  />
                  <Line
                    x1="100"
                    y1="100"
                    x2="100"
                    y2="20"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                    strokeDasharray="3,3"
                  />
                  <Line
                    x1="100"
                    y1="100"
                    x2="176"
                    y2="75"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                    strokeDasharray="3,3"
                  />
                  <Line
                    x1="100"
                    y1="100"
                    x2="147"
                    y2="164"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                    strokeDasharray="3,3"
                  />
                  <Line
                    x1="100"
                    y1="100"
                    x2="53"
                    y2="164"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                    strokeDasharray="3,3"
                  />
                  <Line
                    x1="100"
                    y1="100"
                    x2="24"
                    y2="75"
                    stroke={colors.textPrimary}
                    strokeWidth="0.5"
                    strokeDasharray="3,3"
                  />
                </G>
                <Polygon
                  points="100,30 150,83 135,148 65,148 30,77"
                  fill="rgba(61, 56, 48, 0.08)"
                  stroke={colors.textPrimary}
                  strokeWidth="1.5"
                />
                <Circle cx="100" cy="30" r="4" fill={colors.textPrimary} />
                <Circle cx="150" cy="83" r="4" fill={colors.textPrimary} />
                <Circle cx="135" cy="148" r="4" fill={colors.textPrimary} />
                <Circle cx="65" cy="148" r="4" fill={colors.textPrimary} />
                <Circle cx="30" cy="77" r="4" fill={colors.textPrimary} />
                <SvgText
                  x="100"
                  y="12"
                  textAnchor="middle"
                  fontSize="7"
                  fill={colors.textSecondary}
                  fontFamily="monospace"
                >
                  CHILL
                </SvgText>
                <SvgText
                  x="182"
                  y="74"
                  textAnchor="start"
                  fontSize="7"
                  fill={colors.textSecondary}
                  fontFamily="monospace"
                >
                  PARTY
                </SvgText>
                <SvgText
                  x="148"
                  y="178"
                  textAnchor="middle"
                  fontSize="7"
                  fill={colors.textSecondary}
                  fontFamily="monospace"
                >
                  DINING
                </SvgText>
                <SvgText
                  x="52"
                  y="178"
                  textAnchor="middle"
                  fontSize="11"
                  fill={colors.textSecondary}
                  fontFamily="monospace"
                >
                  VIEWS
                </SvgText>
                <SvgText
                  x="4"
                  y="74"
                  textAnchor="start"
                  fontSize="7"
                  fill={colors.textSecondary}
                  fontFamily="monospace"
                >
                  STREET
                </SvgText>
              </Svg>
            </View>
          </Card>
        </View>

        {/* INDIVIDUAL SAVED SPOTS */}
        <View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 16,
            }}
          >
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
              SAVED SPOTS_
            </Text>
            <View
              style={{ flex: 1, height: 1, backgroundColor: colors.border }}
            />
          </View>

          {saved.length === 0 ? (
            <Card style={{ alignItems: "center", padding: 32 }}>
              <Heart
                size={32}
                color={colors.border}
                style={{ marginBottom: 12 }}
              />
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: colors.textSecondary,
                  marginBottom: 4,
                }}
              >
                No saved spots yet
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 20,
                }}
              >
                Tap the heart icon on any restaurant to save it to your vault.
              </Text>
            </Card>
          ) : (
            <Card style={{ padding: 0, overflow: "hidden" }}>
              {saved.map((entry, idx) => (
                <Pressable
                  key={entry.slug}
                  onPress={() => router.push(`/restaurant/${entry.slug}`)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                    borderBottomWidth: idx < saved.length - 1 ? 1 : 0,
                    borderBottomColor: "#1a1a1a",
                  }}
                >
                  <Heart
                    size={12}
                    color={colors.textPrimary}
                    fill={colors.textPrimary}
                    style={{ marginRight: 12 }}
                  />
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 12,
                      fontWeight: "700",
                      color: colors.textPrimary,
                      flex: 1,
                      textTransform: "uppercase",
                    }}
                    numberOfLines={1}
                  >
                    {entry.name}
                  </Text>
                  <ChevronRight size={14} color={colors.textSecondary} />
                </Pressable>
              ))}
            </Card>
          )}
        </View>

        {/* MY PLANS */}
        <View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 16,
            }}
          >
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
              MY PLANS_
            </Text>
            <View
              style={{ flex: 1, height: 1, backgroundColor: colors.border }}
            />
          </View>

          {!user ? (
            <Card style={{ alignItems: "center", padding: 32 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 18,
                }}
              >
                SIGN IN TO SYNC SAVED ROUTES, SHARE LINKS, AND COMPLETION
                HISTORY.
              </Text>
            </Card>
          ) : plansLoading ? (
            <Card style={{ gap: 12 }}>
              <ShimmerSkeleton height={74} radius={12} />
              <ShimmerSkeleton height={74} radius={12} />
              <ShimmerSkeleton height={74} radius={12} />
            </Card>
          ) : plans.length === 0 ? (
            <Card style={{ alignItems: "center", padding: 32 }}>
              <CheckCircle2
                size={32}
                color={colors.border}
                style={{ marginBottom: 12 }}
              />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 15,
                  fontWeight: "700",
                  color: colors.textPrimary,
                  marginBottom: 6,
                }}
              >
                No saved plans yet
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  textAlign: "center",
                  lineHeight: 18,
                }}
              >
                Save a generated itinerary and it will live here with share
                links and revisit controls.
              </Text>
            </Card>
          ) : (
            <View style={{ gap: 14 }}>
              {plans.map((plan) => (
                <Card key={plan.id}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      gap: 10,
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
                        {plan.completed_at ? "COMPLETED PLAN" : "ACTIVE PLAN"}
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 16,
                          fontWeight: "900",
                          color: colors.textPrimary,
                          marginTop: 6,
                          textTransform: "uppercase",
                        }}
                      >
                        {plan.title}
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 10,
                          color: colors.textSecondary,
                          marginTop: 8,
                        }}
                      >
                        ${plan.total_estimated_spend.toFixed(2)} ·{" "}
                        {plan.people === 1 ? "SOLO" : `${plan.people} PEOPLE`} ·{" "}
                        {plan.stops} STOP{plan.stops === 1 ? "" : "S"}
                      </Text>
                    </View>
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        alignSelf: "flex-start",
                        backgroundColor: plan.completed_at
                          ? colors.textPrimary
                          : colors.background,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 9,
                          fontWeight: "900",
                          color: plan.completed_at
                            ? colors.background
                            : colors.textPrimary,
                        }}
                      >
                        {plan.completed_at ? "DONE" : "SAVED"}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
                    <Pressable
                      onPress={() => {
                        tapHaptic().catch(() => {});
                        router.push(`/shared-plan/${plan.share_token}` as any);
                      }}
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
                          letterSpacing: 1,
                        }}
                      >
                        OPEN
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        tapHaptic().catch(() => {});
                        router.push({
                          pathname: "/plan",
                          params: asRouteParams(plan.input_params),
                        });
                      }}
                      style={{
                        flex: 1,
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        paddingVertical: 10,
                        alignItems: "center",
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <RefreshCw size={12} color={colors.textPrimary} />
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            fontWeight: "900",
                            color: colors.textPrimary,
                            letterSpacing: 1,
                          }}
                        >
                          REGEN
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        tapHaptic().catch(() => {});
                        await openShareSheet(
                          plan.title,
                          buildShareUrl(`/shared-plan/${plan.share_token}`),
                        );
                        if (user?.id === plan.user_id) {
                          await trackSharedPlan(
                            plan.id,
                            plan.share_token,
                          ).catch(() => {});
                        }
                      }}
                      style={{
                        flex: 1,
                        borderWidth: 1,
                        borderColor: colors.textPrimary,
                        backgroundColor: colors.textPrimary,
                        paddingVertical: 10,
                        alignItems: "center",
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Share2 size={12} color={colors.background} />
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            fontWeight: "900",
                            color: colors.background,
                            letterSpacing: 1,
                          }}
                        >
                          SHARE
                        </Text>
                      </View>
                    </Pressable>
                  </View>
                </Card>
              ))}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, RefreshCw, Share2 } from "lucide-react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { FlipCard } from "@/components/FlipCard";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { trackEvent } from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import {
  generateAIPlans,
  type AIPlan,
  type MealOption,
} from "@/lib/ai-planner";
import {
  buildShareUrl,
  createPlanPoll,
  openShareSheet,
  saveGeneratedPlan,
  trackSharedPlan,
  type SavedPlanRecord,
} from "@/lib/plans";
import { openPlanCalendarDraft } from "@/lib/calendar";
import { successHaptic, tapHaptic } from "@/lib/haptics";
import { getCalendarSyncEnabled } from "@/lib/user-settings";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});
const AnimatedPressableBase = Animated.createAnimatedComponent(Pressable);

function AnimatedPressable({ entering, style, children, ...props }: any) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const content = (
    <AnimatedPressableBase
      {...props}
      onPress={async (event: any) => {
        tapHaptic().catch(() => {});
        await props.onPress?.(event);
      }}
      onPressIn={() => {
        scale.value = withSpring(0.985);
      }}
      onPressOut={() => {
        scale.value = withSpring(1);
      }}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressableBase>
  );

  if (entering) {
    return (
      <Animated.View entering={entering} style={style}>
        {content}
      </Animated.View>
    );
  }

  return content;
}

function showNotice(title: string, message: string) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.alert(`${title}: ${message}`);
    return;
  }
  Alert.alert(title, message);
}

function buildSplitCopyText(
  venue: string,
  combo: MealOption,
  people: number,
): string {
  return [
    `${venue} - ${combo.combo_name}`,
    `Total: $${combo.combo_total.toFixed(2)}`,
    `Split ${people} ways: $${(combo.combo_total / Math.max(people, 1)).toFixed(2)} each`,
  ].join("\n");
}

export default function PlanScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams();

  const budget = Number(params.budget) || 50;
  const vibe = (params.vibe as string) || "";
  const location = (params.location as string) || "";
  const transport = (params.transport as string) || "Own car";
  const people = Number(params.people) || 2;
  const stops = Number(params.stops) || 4;
  const cuisine = (params.cuisine as string) || "";

  const [screenState, setScreenState] = useState<
    "generating" | "picking" | "viewing" | "error"
  >("generating");
  const [plans, setPlans] = useState<AIPlan[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [savedPlan, setSavedPlan] = useState<SavedPlanRecord | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);

  useEffect(() => {
    generate();
  }, []);

  const selectedPlan = useMemo(
    () => (selectedIndex == null ? null : (plans[selectedIndex] ?? null)),
    [plans, selectedIndex],
  );

  useEffect(() => {
    if (screenState !== "viewing" || !selectedPlan || selectedIndex == null) {
      return;
    }

    trackEvent("plan_viewed", {
      selected_index: selectedIndex,
      title: selectedPlan.plan_title,
      budget,
      people,
      stops,
      total_estimated_spend: selectedPlan.total_estimated_spend,
      mode: selectedPlan.mode ?? "standard",
    }).catch(() => {});
  }, [budget, people, screenState, selectedIndex, selectedPlan, stops]);

  async function generate() {
    setScreenState("generating");
    setError("");
    setSelectedIndex(null);
    setSavedPlan(null);
    trackEvent("plan_generation_started", {
      budget,
      vibe: vibe || null,
      location: location || null,
      transport,
      people,
      stops,
      cuisine: cuisine || null,
    }).catch(() => {});

    try {
      const nextPlans = await generateAIPlans(
        budget,
        vibe,
        location,
        transport,
        people,
        stops,
        cuisine,
      );
      setPlans(nextPlans);
      setConfettiKey(Date.now());
      trackEvent("plan_generation_completed", {
        result_count: nextPlans.length,
        contains_offline_mode: nextPlans.some(
          (plan) => plan.mode === "offline",
        ),
        budget,
        people,
        stops,
      }).catch(() => {});
      successHaptic().catch(() => {});
      setScreenState("picking");
    } catch (err: any) {
      trackEvent("plan_generation_failed", {
        message: err?.message ?? "unknown",
        budget,
        people,
        stops,
      }).catch(() => {});
      setError(
        err?.message ?? "Something went wrong while generating the plan.",
      );
      setScreenState("error");
    }
  }

  async function requireSignedIn(message: string): Promise<boolean> {
    if (user) return true;
    showNotice("Sign in required", message);
    router.push("/settings");
    return false;
  }

  async function handleSavePlan(shareAfter = false) {
    if (!selectedPlan) return;
    if (
      !(await requireSignedIn("Sign in from settings to save and share plans."))
    )
      return;

    setSaving(true);
    setError("");

    try {
      const stored =
        savedPlan ??
        (await saveGeneratedPlan(selectedPlan, {
          budget,
          vibe,
          location,
          transport,
          people,
          stops,
          cuisine,
          selected_index: selectedIndex ?? undefined,
        }));
      setSavedPlan(stored);

      if (shareAfter) {
        const shareUrl = buildShareUrl(`/shared-plan/${stored.share_token}`);
        await openShareSheet(stored.title, shareUrl);
        await trackSharedPlan(stored.id, stored.share_token).catch(() => {});
      } else {
        const calendarSyncEnabled = await getCalendarSyncEnabled().catch(
          () => false,
        );
        showNotice(
          "Plan saved",
          calendarSyncEnabled
            ? "This route is in My Plans. Opening a calendar draft now."
            : "This route is now in My Plans on your profile.",
        );
        if (calendarSyncEnabled) {
          await openPlanCalendarDraft(selectedPlan).catch(() => {});
        }
      }
    } catch (err: any) {
      trackEvent("plan_save_failed", {
        share_after: shareAfter,
        message: err?.message ?? "unknown",
      }).catch(() => {});
      setError(err?.message ?? "Failed to save this plan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreatePoll() {
    if (
      !(await requireSignedIn(
        "Sign in from settings to create a group poll link.",
      ))
    )
      return;

    setCreatingPoll(true);
    setError("");
    trackEvent("plan_poll_requested", {
      option_count: plans.length,
      people,
      location: location || null,
    }).catch(() => {});
    try {
      const poll = await createPlanPoll(plans, {
        title: `${location || vibe || "Crew"} plan poll`,
        question: `Vote on the move for ${people === 1 ? "solo mode" : `${people} people`}.`,
      });
      const shareUrl = buildShareUrl(`/poll/${poll.share_token}`);
      await openShareSheet(poll.title, shareUrl);
    } catch (err: any) {
      trackEvent("plan_poll_failed", {
        message: err?.message ?? "unknown",
        option_count: plans.length,
      }).catch(() => {});
      setError(err?.message ?? "Failed to create the poll.");
    } finally {
      setCreatingPoll(false);
    }
  }

  async function handleCopySplit(venue: string, combo: MealOption) {
    tapHaptic().catch(() => {});
    await copyText(buildSplitCopyText(venue, combo, people));
    trackEvent("split_copied", {
      venue,
      combo_name: combo.combo_name,
      people,
      combo_total: combo.combo_total,
    }).catch(() => {});
    showNotice(
      "Split copied",
      `Copied ${combo.combo_name} for ${people} people.`,
    );
  }

  if (screenState === "generating") {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          paddingHorizontal: 20,
          paddingTop: 72,
        }}
      >
        <Animated.View entering={FadeIn.duration(1000)}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 20,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 4,
              textAlign: "center",
            }}
          >
            BUILDING YOUR NIGHT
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
            Pulling venue context, pricing, and route patterns.
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: colors.textSecondary,
              marginTop: 6,
              lineHeight: 18,
              textAlign: "center",
            }}
          >
            Locking three distinct routes before the reveal.
          </Text>
          <View style={{ marginTop: 28, gap: 14, width: "100%" }}>
            <ShimmerSkeleton height={92} radius={18} />
            <ShimmerSkeleton height={170} radius={18} />
            <ShimmerSkeleton height={170} radius={18} />
          </View>
        </Animated.View>
      </View>
    );
  }

  if (screenState === "error") {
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
            backgroundColor: colors.background,
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 18,
              color: colors.textPrimary,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            ERROR_
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 12,
              color: colors.textSecondary,
              marginTop: 8,
              textAlign: "center",
            }}
          >
            {error}
          </Text>
          <Pressable
            onPress={generate}
            style={{
              borderWidth: 1,
              borderColor: colors.textPrimary,
              paddingHorizontal: 24,
              paddingVertical: 10,
              marginTop: 16,
              backgroundColor: colors.textPrimary,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 12,
                color: colors.background,
                fontWeight: "700",
                textTransform: "uppercase",
                letterSpacing: 2,
              }}
            >
              RETRY
            </Text>
          </Pressable>
          <Pressable onPress={() => router.back()} style={{ marginTop: 12 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
              }}
            >
              [ GO BACK ]
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (screenState === "picking") {
    const isOfflineMode = plans.some((plan) => plan.mode === "offline");

    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ConfettiBurst runKey={confettiKey} />
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          <View
            style={{
              paddingHorizontal: 16,
              paddingTop: 56,
              paddingBottom: 8,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <Pressable
              onPress={() => router.back()}
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                padding: 8,
              }}
            >
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 18,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                }}
              >
                SELECT SPOT
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                }}
              >
                ${budget} · {people === 1 ? "1 PLAYER" : `${people} PLAYERS`} ·{" "}
                {stops === 1 ? "1 STOP" : `${stops} STOPS`}
              </Text>
            </View>
            <Pressable
              onPress={generate}
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                padding: 8,
              }}
            >
              <RefreshCw size={16} color={colors.textPrimary} />
            </Pressable>
          </View>

          <View
            style={{
              height: 1,
              backgroundColor: colors.textPrimary,
              marginHorizontal: 16,
              marginBottom: 16,
            }}
          />

          {isOfflineMode ? (
            <View
              style={{
                marginHorizontal: 16,
                marginBottom: 16,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textPrimary,
                  letterSpacing: 1.5,
                  textTransform: "uppercase",
                }}
              >
                Offline Estimate Mode
              </Text>
            </View>
          ) : null}

          <View
            style={{
              marginHorizontal: 16,
              marginBottom: 18,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              padding: 14,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
                letterSpacing: 2,
                marginBottom: 8,
              }}
            >
              GROUP PLANNING
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
                lineHeight: 18,
                marginBottom: 12,
              }}
            >
              Turn these 3 routes into one poll link and let everyone vote in
              WhatsApp or iMessage before anyone moves.
            </Text>
            <Pressable
              onPress={handleCreatePoll}
              disabled={creatingPoll || plans.length === 0}
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: colors.textPrimary,
                paddingVertical: 12,
                alignItems: "center",
                opacity: creatingPoll ? 0.7 : 1,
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
                {creatingPoll ? "BUILDING POLL..." : "CREATE GROUP POLL"}
              </Text>
            </Pressable>
          </View>

          {error ? (
            <View
              style={{
                marginHorizontal: 16,
                marginBottom: 16,
                borderWidth: 1,
                borderColor: "#f87171",
                padding: 12,
              }}
            >
              <Text
                style={{ fontFamily: mono, fontSize: 10, color: "#f87171" }}
              >
                {error}
              </Text>
            </View>
          ) : null}

          {plans.map((plan, index) => (
            <AnimatedPressable
              key={`${plan.plan_title}-${index}`}
              entering={FadeInDown.delay(index * 120).springify()}
              onPress={() => {
                trackEvent("plan_option_selected", {
                  selected_index: index,
                  title: plan.plan_title,
                  total_estimated_spend: plan.total_estimated_spend,
                  mode: plan.mode ?? "standard",
                }).catch(() => {});
                setSelectedIndex(index);
                setSavedPlan(null);
                setScreenState("viewing");
              }}
              style={{ marginHorizontal: 16, marginBottom: 16 }}
            >
              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  backgroundColor: colors.background,
                  shadowColor: colors.textPrimary,
                  shadowOffset: { width: 4, height: 4 },
                  shadowOpacity: 1,
                  shadowRadius: 0,
                  elevation: 4,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: 16,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        backgroundColor: colors.textPrimary,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 14,
                          fontWeight: "900",
                          color: colors.background,
                        }}
                      >
                        {String.fromCharCode(65 + index)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontFamily: mono,
                        fontSize: 14,
                        fontWeight: "700",
                        color: colors.textPrimary,
                        textTransform: "uppercase",
                      }}
                      numberOfLines={1}
                    >
                      {plan.plan_title}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                    }}
                  >
                    ▸
                  </Text>
                </View>

                <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: colors.textSecondary,
                      fontStyle: "italic",
                    }}
                  >
                    {plan.tagline}
                  </Text>
                </View>

                <View style={{ padding: 16, gap: 6 }}>
                  {plan.itinerary.map((item, itemIndex) => (
                    <View
                      key={`${item.location}-${itemIndex}`}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          color: colors.textSecondary,
                          flex: 1,
                        }}
                        numberOfLines={1}
                      >
                        {itemIndex + 1}. {item.location}
                      </Text>
                      <Text
                        style={{
                          fontFamily: mono,
                          fontSize: 11,
                          color: colors.textPrimary,
                          fontWeight: "700",
                        }}
                      >
                        ${item.estimated_cost_usd}
                      </Text>
                    </View>
                  ))}
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.textSecondary,
                      textTransform: "uppercase",
                      letterSpacing: 2,
                    }}
                  >
                    TOTAL
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 20,
                      fontWeight: "900",
                      color: colors.textPrimary,
                    }}
                  >
                    ${plan.total_estimated_spend}
                  </Text>
                </View>
              </View>
            </AnimatedPressable>
          ))}
        </ScrollView>
      </View>
    );
  }

  if (!selectedPlan) return null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ConfettiBurst runKey={confettiKey} />
      <ScrollView contentContainerStyle={{ paddingBottom: 180 }}>
        <View
          style={{ paddingTop: 48, paddingBottom: 12, alignItems: "center" }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 22,
              fontWeight: "900",
              color: colors.textPrimary,
              letterSpacing: -1,
              textTransform: "uppercase",
            }}
          >
            WE OUTSIDE
          </Text>
          <View
            style={{
              height: 1,
              width: "100%",
              backgroundColor: colors.textPrimary,
              marginVertical: 12,
            }}
          />
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              letterSpacing: 4,
            }}
          >
            PLAN GENERATED SUCCESSFULLY_
          </Text>
        </View>

        <View style={{ paddingHorizontal: 16, marginBottom: 24 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 14,
                fontWeight: "700",
                color: colors.textPrimary,
                borderBottomWidth: 1,
                borderBottomColor: colors.textPrimary,
                paddingBottom: 4,
              }}
            >
              CURATED ROUTE v1.0
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setScreenState("picking")}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  padding: 6,
                }}
              >
                <ArrowLeft size={14} color={colors.textPrimary} />
              </Pressable>
              <Pressable
                onPress={generate}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  padding: 6,
                }}
              >
                <RefreshCw size={14} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {savedPlan ? (
            <View
              style={{
                marginTop: 10,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 6,
                alignSelf: "flex-start",
                backgroundColor: colors.textPrimary,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.background,
                  textTransform: "uppercase",
                  letterSpacing: 1.5,
                }}
              >
                Saved to My Plans
              </Text>
            </View>
          ) : null}

          {selectedPlan.mode === "offline" ? (
            <View
              style={{
                marginTop: 10,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 6,
                alignSelf: "flex-start",
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 1.5,
                }}
              >
                Offline Estimate Mode
              </Text>
            </View>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 32 }}>
          {selectedPlan.itinerary.map((item, index) => (
            <View
              key={`${item.location}-${index}`}
              style={{
                flexDirection: "row",
                gap: 16,
                alignItems: "flex-start",
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  backgroundColor: colors.textPrimary,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 2,
                  borderColor: colors.textPrimary,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 14,
                    fontWeight: "900",
                    color: colors.background,
                  }}
                >
                  {index + 1}
                </Text>
              </View>

              <View
                style={{
                  flex: 1,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  backgroundColor: colors.background,
                  shadowColor: colors.textPrimary,
                  shadowOffset: { width: 4, height: 4 },
                  shadowOpacity: 1,
                  shadowRadius: 0,
                  elevation: 4,
                  padding: 16,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 14,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    textTransform: "uppercase",
                    marginBottom: 6,
                  }}
                >
                  {item.location}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginBottom: 8,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: colors.textSecondary,
                    }}
                  >
                    TIME: {item.time}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: colors.textSecondary,
                    }}
                  >
                    EST: ${item.estimated_cost_usd}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 11,
                    color: colors.textSecondary,
                    lineHeight: 18,
                  }}
                >
                  {item.activity}
                </Text>

                {item.meal_options?.length ? (
                  <View
                    style={{
                      marginTop: 12,
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                      paddingTop: 10,
                      gap: 10,
                    }}
                  >
                    {item.meal_options.map((combo, comboIndex) => (
                      <View
                        key={`${combo.combo_name}-${comboIndex}`}
                        style={{
                          borderWidth: 1,
                          borderColor: colors.border,
                          padding: 10,
                        }}
                      >
                        <FlipCard
                          style={{
                            borderWidth: 1,
                            borderColor: colors.textPrimary,
                            padding: 10,
                            marginBottom: 10,
                          }}
                          front={
                            <View>
                              <Text
                                style={{
                                  fontFamily: mono,
                                  fontSize: 10,
                                  color: colors.textPrimary,
                                  fontWeight: "700",
                                  textTransform: "uppercase",
                                }}
                              >
                                {combo.combo_name}
                              </Text>
                              <Text
                                style={{
                                  fontFamily: mono,
                                  fontSize: 9,
                                  color: colors.textSecondary,
                                  marginTop: 4,
                                }}
                              >
                                Tap to flip and reveal the combo breakdown.
                              </Text>
                            </View>
                          }
                          back={
                            <View>
                              <Text
                                style={{
                                  fontFamily: mono,
                                  fontSize: 9,
                                  color: colors.textSecondary,
                                  textTransform: "uppercase",
                                  marginBottom: 6,
                                  letterSpacing: 1,
                                }}
                              >
                                Combo reveal
                              </Text>
                              {combo.items
                                .slice(0, 3)
                                .map((menuItem, menuIndex) => (
                                  <Text
                                    key={`${menuItem.dish}-${menuIndex}-preview`}
                                    style={{
                                      fontFamily: mono,
                                      fontSize: 10,
                                      color: menuItem.is_extra
                                        ? "#f87171"
                                        : colors.textSecondary,
                                      marginBottom: 4,
                                    }}
                                    numberOfLines={1}
                                  >
                                    {menuItem.is_extra ? "+ " : "· "}
                                    {menuItem.dish}
                                  </Text>
                                ))}
                            </View>
                          }
                        />

                        <View
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            gap: 10,
                            marginBottom: 8,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                color: colors.textPrimary,
                                fontWeight: "700",
                                textTransform: "uppercase",
                              }}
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
                              ${combo.combo_total.toFixed(2)} total · $
                              {(
                                combo.combo_total / Math.max(people, 1)
                              ).toFixed(2)}{" "}
                              / person
                            </Text>
                          </View>
                          <View style={{ alignItems: "flex-end", gap: 6 }}>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                color: colors.textPrimary,
                                fontWeight: "700",
                              }}
                            >
                              ${combo.combo_total}
                            </Text>
                            <Pressable
                              onPress={() =>
                                handleCopySplit(item.location, combo)
                              }
                              style={{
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
                                  color: colors.textPrimary,
                                  letterSpacing: 1,
                                }}
                              >
                                COPY SPLIT
                              </Text>
                            </Pressable>
                          </View>
                        </View>

                        {combo.items.map((menuItem, menuIndex) => (
                          <View
                            key={`${menuItem.dish}-${menuIndex}`}
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              paddingVertical: 2,
                              alignItems: "center",
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                color: menuItem.is_extra
                                  ? "#f87171"
                                  : colors.textSecondary,
                                flex: 1,
                              }}
                              numberOfLines={1}
                            >
                              {menuItem.is_extra ? "+ " : "· "}
                              {menuItem.dish}
                            </Text>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                color: menuItem.is_extra
                                  ? "#f87171"
                                  : colors.textSecondary,
                              }}
                            >
                              {menuItem.is_extra ? "+" : ""}${menuItem.price}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </View>

        <View style={{ alignItems: "center", marginTop: 40 }}>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textPrimary,
              letterSpacing: 4,
              textTransform: "uppercase",
              marginBottom: 12,
            }}
          >
            Total Trip Damage
          </Text>
          <View
            style={{
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: colors.textPrimary,
              paddingVertical: 8,
              paddingHorizontal: 32,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 48,
                fontWeight: "900",
                color: colors.textPrimary,
              }}
            >
              ${selectedPlan.total_estimated_spend}
            </Text>
          </View>
        </View>

        {selectedPlan.pro_tip ? (
          <View
            style={{
              marginHorizontal: 16,
              marginTop: 24,
              borderWidth: 1,
              borderColor: colors.border,
              padding: 16,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
                textTransform: "uppercase",
                letterSpacing: 2,
                marginBottom: 6,
              }}
            >
              // PRO TIP
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
                lineHeight: 18,
              }}
            >
              {selectedPlan.pro_tip}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View
            style={{
              marginHorizontal: 16,
              marginTop: 16,
              borderWidth: 1,
              borderColor: "#f87171",
              padding: 12,
            }}
          >
            <Text style={{ fontFamily: mono, fontSize: 10, color: "#f87171" }}>
              {error}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          padding: 16,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.textPrimary,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", gap: 8 }}>
          <AnimatedPressable
            onPress={() => handleSavePlan(false)}
            style={{
              flex: 1,
              backgroundColor: colors.textPrimary,
              paddingVertical: 16,
              alignItems: "center",
              borderWidth: 2,
              borderColor: colors.textPrimary,
              opacity: saving ? 0.7 : 1,
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 12,
                fontWeight: "900",
                color: colors.background,
                textTransform: "uppercase",
                letterSpacing: 3,
              }}
            >
              {saving
                ? "[ SAVING... ]"
                : savedPlan
                  ? "[ SAVED ]"
                  : "[ SAVE PLAN ]"}
            </Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => handleSavePlan(true)}
            style={{
              flex: 1,
              backgroundColor: colors.background,
              paddingVertical: 16,
              alignItems: "center",
              borderWidth: 2,
              borderColor: colors.textPrimary,
              opacity: saving ? 0.7 : 1,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Share2 size={14} color={colors.textPrimary} />
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 12,
                  fontWeight: "900",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 3,
                }}
              >
                SHARE LINK
              </Text>
            </View>
          </AnimatedPressable>
        </View>

        <Pressable
          onPress={() => router.push("/profile")}
          style={{ alignItems: "center", paddingVertical: 4 }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              letterSpacing: 2,
            }}
          >
            OPEN MY PLANS
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

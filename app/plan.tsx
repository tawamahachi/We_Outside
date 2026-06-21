import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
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
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { trackEvent } from "@/lib/analytics";
import { copyText } from "@/lib/clipboard";
import {
  generateAIPlansWithSkeletons,
  reshufflePlanMeals,
  type AIPlan,
  type MealOption,
  type ItineraryPlanSkeleton,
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
import { ExtrudedText, RouteTimeline } from "@/components/ui";
import { DEPTH } from "@/lib/design";

const VIBE_QUESTIONS = [
  {
    id: "mealWeight",
    index: "01",
    label: "HOW ARE YOU EATING TONIGHT?",
    options: [
      { value: "heavy", label: "FULL SPREAD", sub: "Proper mains, courses, sides" },
      { value: "light", label: "LIGHT BITES", sub: "Small plates and snacks" },
      { value: "drinks", label: "DRINKS HEAVY", sub: "Mostly drinks, minimal food" },
    ],
  },
  {
    id: "drinkPref",
    index: "02",
    label: "WHAT'S FLOWING?",
    options: [
      { value: "sober", label: "KEEPING IT CLEAN", sub: "Non-alcoholic all the way" },
      { value: "mixed", label: "BOTH WELCOME", sub: "Mocktails & cocktails" },
      { value: "alcoholic", label: "DRINKS FLOWING", sub: "Cocktails, wine, beers" },
    ],
  },
  {
    id: "diningPace",
    index: "03",
    label: "WHAT'S THE ENERGY?",
    options: [
      { value: "sitdown", label: "SIT DOWN & SAVOUR", sub: "Full restaurant experience" },
      { value: "fast", label: "FAST & MOVE", sub: "Quick stops, keep it moving" },
      { value: "mixed", label: "MIXED STOPS", sub: "Fast and sit-down combined" },
    ],
  },
  {
    id: "occasion",
    index: "04",
    label: "WHO'S THE NIGHT FOR?",
    options: [
      { value: "date", label: "DATE NIGHT", sub: "Romantic, intimate setting" },
      { value: "squad", label: "SQUAD UP", sub: "Group plans, high energy" },
      { value: "family", label: "FAMILY MODE", sub: "Family-friendly venues" },
      { value: "solo", label: "SOLO MISSION", sub: "Just me, no limits" },
    ],
  },
] as const;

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
  const activity = (params.activity as string) || "";

  const [screenState, setScreenState] = useState<
    "generating" | "picking" | "viewing" | "error"
  >("generating");
  const [plans, setPlans] = useState<AIPlan[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [seenVenueNames, setSeenVenueNames] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [savedPlan, setSavedPlan] = useState<SavedPlanRecord | null>(null);
  const [skeletons, setSkeletons] = useState<ItineraryPlanSkeleton[]>([]);
  const [reshuffling, setReshuffling] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const [showQuestionnaire, setShowQuestionnaire] = useState(true);
  const [qAnswers, setQAnswers] = useState<Record<string, string>>({});
  const [qCustomText, setQCustomText] = useState("");
  const [userPrefs, setUserPrefs] = useState("");

  useEffect(() => {
    // Questionnaire handles the generation trigger on first load
  }, []);

  function compilePrefs(answers: Record<string, string>, customText: string): string {
    const mealMap: Record<string, string> = {
      heavy: "serve a full heavy meal with proper mains and sides",
      light: "keep it light with small plates and snacks",
      drinks: "focus on drinks with minimal food",
    };
    const drinkMap: Record<string, string> = {
      sober: "non-alcoholic drinks only, absolutely no alcohol",
      mixed: "mix of alcoholic and non-alcoholic drinks",
      alcoholic: "alcoholic drinks preferred — cocktails, wine, or beers",
    };
    const paceMap: Record<string, string> = {
      sitdown: "sit-down restaurant dining experience, take time at each stop",
      fast: "fast casual or quick service preferred, keep the night moving",
      mixed: "mix of fast casual and sit-down dining",
    };
    const occasionMap: Record<string, string> = {
      date: "romantic date night atmosphere",
      squad: "group squad energy, lively fun setting",
      family: "family-friendly venues and menus",
      solo: "solo dining experience",
    };
    const parts: string[] = [];
    if (answers.mealWeight && mealMap[answers.mealWeight]) parts.push(mealMap[answers.mealWeight]);
    if (answers.drinkPref && drinkMap[answers.drinkPref]) parts.push(drinkMap[answers.drinkPref]);
    if (answers.diningPace && paceMap[answers.diningPace]) parts.push(paceMap[answers.diningPace]);
    if (answers.occasion && occasionMap[answers.occasion]) parts.push(occasionMap[answers.occasion]);
    if (customText.trim()) parts.push(customText.trim());
    return parts.join("; ");
  }

  function handleQuestionnaireSubmit(skip = false) {
    const prefs = skip ? "" : compilePrefs(qAnswers, qCustomText);
    setUserPrefs(prefs);
    setShowQuestionnaire(false);
    generate(prefs);
  }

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

  async function generate(extraPrefs?: string) {
    // Collect the venue names shown in the current plans so the next generation
    // avoids repeating them. Accumulate across all rounds.
    const currentVenueNames = plans.flatMap((p) =>
      p.itinerary.map((s) => {
        const raw = s.location ?? "";
        return (raw.includes(" · ") ? raw.split(" · ")[0] : raw).trim().toLowerCase();
      }),
    ).filter(Boolean);
    const exclusions = [...seenVenueNames, ...currentVenueNames];
    if (currentVenueNames.length) setSeenVenueNames(exclusions);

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
      const effectivePrefs = extraPrefs !== undefined ? extraPrefs : userPrefs;
      const effectiveVibe = effectivePrefs
        ? `${vibe}${vibe ? " | " : ""}${effectivePrefs}`.trim()
        : vibe;
      const { plans: nextPlans, skeletons: nextSkeletons } = await generateAIPlansWithSkeletons(
        budget,
        effectiveVibe,
        location,
        transport,
        people,
        stops,
        cuisine,
        activity,
        exclusions.length ? exclusions : undefined,
      );
      setPlans(nextPlans);
      setSkeletons(nextSkeletons);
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

  async function reshuffleMeals() {
    if (selectedIndex == null || !skeletons[selectedIndex]) return;
    setReshuffling(true);
    setSavedPlan(null);
    setError("");
    try {
      const updatedPlan = await reshufflePlanMeals(skeletons[selectedIndex], {
        people,
        budget,
        vibe,
        cuisine,
        activity,
        location,
        transport,
        previousPlan: selectedPlan ?? undefined,
      });
      setPlans((prev) => {
        const next = [...prev];
        next[selectedIndex] = updatedPlan;
        return next;
      });
    } catch (err: any) {
      setError(err?.message ?? "Failed to reshuffle meals.");
    } finally {
      setReshuffling(false);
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

  if (showQuestionnaire) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {/* Faint skeleton visible behind the questionnaire for context */}
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            opacity: 0.1,
            paddingHorizontal: 20,
            paddingTop: 72,
          }}
        >
          <View style={{ alignItems: "center", marginBottom: 18 }}>
            <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={30} depth={4} step={2}>
              WE OUTSIDE
            </ExtrudedText>
          </View>
          <View style={{ gap: 14, marginTop: 28 }}>
            <ShimmerSkeleton height={92} radius={18} />
            <ShimmerSkeleton height={170} radius={18} />
            <ShimmerSkeleton height={170} radius={18} />
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 160 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ paddingTop: 64, paddingHorizontal: 16 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.accent,
                letterSpacing: 3,
                marginBottom: 4,
                textTransform: "uppercase",
              }}
            >
              BEFORE WE BUILD YOUR NIGHT
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 22,
                fontWeight: "900",
                color: colors.textPrimary,
                textTransform: "uppercase",
                letterSpacing: 2,
                marginBottom: 6,
              }}
            >
              LOCK IN YOUR VIBE
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                color: colors.textSecondary,
                lineHeight: 18,
              }}
            >
              Help the AI understand exactly what you need tonight.
            </Text>
            <View
              style={{
                height: 1,
                backgroundColor: colors.textPrimary,
                marginTop: 16,
                marginBottom: 28,
              }}
            />

            {VIBE_QUESTIONS.map((q) => (
              <View key={q.id} style={{ marginBottom: 28 }}>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.accent,
                    letterSpacing: 3,
                    marginBottom: 4,
                  }}
                >
                  [{q.index}]
                </Text>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 13,
                    fontWeight: "700",
                    color: colors.textPrimary,
                    textTransform: "uppercase",
                    letterSpacing: 1.5,
                    marginBottom: 10,
                  }}
                >
                  {q.label}
                </Text>
                <View style={{ gap: 8 }}>
                  {q.options.map((opt) => {
                    const isSelected = qAnswers[q.id] === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() =>
                          setQAnswers((prev) => ({ ...prev, [q.id]: opt.value }))
                        }
                        style={{
                          borderWidth: 1.5,
                          borderColor: isSelected ? colors.textPrimary : colors.border,
                          backgroundColor: isSelected ? colors.textPrimary : "transparent",
                          padding: 14,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 12,
                              fontWeight: "700",
                              color: isSelected ? colors.background : colors.textPrimary,
                              textTransform: "uppercase",
                              letterSpacing: 1.5,
                            }}
                          >
                            {opt.label}
                          </Text>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 10,
                              color: isSelected ? colors.background + "BB" : colors.textSecondary,
                              marginTop: 2,
                            }}
                          >
                            {opt.sub}
                          </Text>
                        </View>
                        {isSelected && (
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 14,
                              color: colors.background,
                              fontWeight: "900",
                              marginLeft: 12,
                            }}
                          >
                            ✓
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}

            {/* Free-text question */}
            <View style={{ marginBottom: 28 }}>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.accent,
                  letterSpacing: 3,
                  marginBottom: 4,
                }}
              >
                [05]
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 13,
                  fontWeight: "700",
                  color: colors.textPrimary,
                  textTransform: "uppercase",
                  letterSpacing: 1.5,
                  marginBottom: 6,
                }}
              >
                ANYTHING ELSE WE SHOULD KNOW?
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                  marginBottom: 10,
                  lineHeight: 16,
                }}
              >
                Dietary needs, a special occasion, a craving — the AI listens.
              </Text>
              <TextInput
                value={qCustomText}
                onChangeText={setQCustomText}
                placeholder="e.g. vegetarian only, celebrating a birthday, craving something spicy..."
                placeholderTextColor={colors.textSecondary + "60"}
                multiline
                numberOfLines={3}
                style={{
                  fontFamily: mono,
                  fontSize: 12,
                  color: colors.textPrimary,
                  borderWidth: 1.5,
                  borderColor: colors.border,
                  padding: 14,
                  minHeight: 80,
                  textAlignVertical: "top",
                }}
              />
            </View>
          </View>
        </ScrollView>

        {/* Sticky footer */}
        <View
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            padding: 16,
            backgroundColor: colors.background,
            borderTopWidth: 1.5,
            borderTopColor: colors.textPrimary,
            gap: 10,
          }}
        >
          <Pressable
            onPress={() => handleQuestionnaireSubmit(false)}
            style={{
              backgroundColor: colors.textPrimary,
              paddingVertical: 18,
              alignItems: "center",
            }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 14,
                fontWeight: "900",
                color: colors.background,
                textTransform: "uppercase",
                letterSpacing: 4,
              }}
            >
              LOCK IN →
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleQuestionnaireSubmit(true)}
            style={{ alignItems: "center", paddingVertical: 6 }}
          >
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
                letterSpacing: 2,
                textTransform: "uppercase",
              }}
            >
              [ SKIP — JUST BUILD MY NIGHT ]
            </Text>
          </Pressable>
        </View>
      </View>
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
          <View style={{ alignItems: "center", marginBottom: 18 }}>
            <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={30} depth={4} step={2}>
              WE OUTSIDE
            </ExtrudedText>
          </View>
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
            onPress={() => generate()}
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
              onPress={() => generate()}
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
                  borderWidth: 1.5,
                  borderColor: colors.textPrimary,
                  borderRadius: 6,
                  backgroundColor: colors.surface,
                  shadowColor: colors.hardShadow,
                  shadowOffset: { width: DEPTH.md, height: DEPTH.md },
                  shadowOpacity: 1,
                  shadowRadius: 0,
                  elevation: 6,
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
                        width: 34,
                        height: 34,
                        borderRadius: 4,
                        backgroundColor: colors.accent,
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
          style={{ paddingTop: 52, paddingBottom: 12, alignItems: "center" }}
        >
          <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={26} depth={3} step={1.5}>
            WE OUTSIDE
          </ExtrudedText>
          <View
            style={{
              height: 2,
              width: "100%",
              backgroundColor: colors.textPrimary,
              marginVertical: 14,
            }}
          />
          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: reshuffling ? colors.textSecondary : colors.accent,
              letterSpacing: 4,
            }}
          >
            {reshuffling ? "RESHUFFLING MEALS_" : "PLAN GENERATED SUCCESSFULLY_"}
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
                onPress={reshuffleMeals}
                disabled={reshuffling}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  padding: 6,
                  opacity: reshuffling ? 0.5 : 1,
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

        <View style={{ paddingHorizontal: 16 }}>
          {reshuffling ? (
            <View style={{ gap: 14 }}>
              {selectedPlan.itinerary.map((_, i) => (
                <ShimmerSkeleton key={i} height={200} radius={14} />
              ))}
            </View>
          ) : (
            <RouteTimeline
              stops={selectedPlan.itinerary}
              people={people}
              onCopySplit={handleCopySplit}
            />
          )}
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
              borderTopWidth: 2,
              borderBottomWidth: 2,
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
                color: colors.accent,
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

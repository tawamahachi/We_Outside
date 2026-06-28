import { useEffect, useMemo, useRef, useState } from "react";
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
import { ArrowLeft, MessageCircleMore, RefreshCw, Share2, Sparkles } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import { RouteTimeline, SoftCard, PressableScale } from "@/components/ui";
import { WebSafeSlider } from "@/components/WebSafeSlider";
import { serif, sans, RADIUS, SOFT_SHADOW, SOFT_SHADOW_SM } from "@/lib/design";
import { buildSurprisePlanParams, inferCurrentArea, loadStoredPrefs } from "@/lib/concierge";
import { HOME_VIBE_LABELS } from "@/lib/vibes";
import { Image } from "expo-image";
import { brandMedia } from "@/lib/brand-assets";
import { useSubscription } from "@/context/SubscriptionContext";
import { PaywallModal } from "@/components/PaywallModal";
import { buildConciergePaywallMessage } from "@/lib/concierge-paywall";
import type { FeatureKey } from "@/lib/subscription-tiers";

const VIBE_QUESTIONS = [
  {
    id: "mealWeight",
    label: "How are you eating tonight?",
    options: [
      { value: "heavy", label: "Full spread", sub: "Proper mains, courses, sides" },
      { value: "light", label: "Light bites", sub: "Small plates and snacks" },
      { value: "drinks", label: "Drinks heavy", sub: "Mostly drinks, minimal food" },
    ],
  },
  {
    id: "drinkPref",
    label: "What's flowing?",
    options: [
      { value: "sober", label: "Keeping it clean", sub: "Non-alcoholic all the way" },
      { value: "mixed", label: "Both welcome", sub: "Mocktails & cocktails" },
      { value: "alcoholic", label: "Drinks flowing", sub: "Cocktails, wine, beers" },
    ],
  },
  {
    id: "diningPace",
    label: "What's the energy?",
    options: [
      { value: "sitdown", label: "Sit down & savour", sub: "Full restaurant experience" },
      { value: "fast", label: "Fast & move", sub: "Quick stops, keep it moving" },
      { value: "mixed", label: "Mixed stops", sub: "Fast and sit-down combined" },
    ],
  },
  {
    id: "occasion",
    label: "Who's the night for?",
    options: [
      { value: "date", label: "Date night", sub: "Romantic, intimate setting" },
      { value: "squad", label: "Squad up", sub: "Group plans, high energy" },
      { value: "family", label: "Family mode", sub: "Family-friendly venues" },
      { value: "solo", label: "Solo mission", sub: "Just me, no limits" },
    ],
  },
] as const;

const CUISINE_CHIPS = [
  "CHINESE", "THAI", "INDIAN", "MEXICAN", "PORTUGUESE",
  "JAPANESE", "GREEK", "TURKISH",
];
const ACTIVITY_CHIPS = ["MOVIES", "PARK", "PAINTING", "ROLLER SKATING", "BOWLING"];
const FOOD_CHIPS = [
  { key: "pizza",       label: "Pizza",       emoji: "🍕" },
  { key: "burgers",     label: "Burgers",     emoji: "🍔" },
  { key: "steak",       label: "Steak",       emoji: "🥩" },
  { key: "chicken",     label: "Chicken",     emoji: "🍗" },
  { key: "sushi",       label: "Sushi",       emoji: "🍣" },
  { key: "pasta",       label: "Pasta",       emoji: "🍝" },
  { key: "wraps",       label: "Wraps",       emoji: "🌮" },
  { key: "salads",      label: "Salads",      emoji: "🥗" },
  { key: "noodles",     label: "Noodles",     emoji: "🍜" },
  { key: "desserts",    label: "Desserts",    emoji: "🍰" },
  { key: "coffee",      label: "Coffee",      emoji: "☕" },
  { key: "traditional", label: "Traditional", emoji: "🥘" },
];
const titleCase = (s: string) =>
  s.replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());

interface GenParams {
  budget: number;
  vibe: string;
  location: string;
  transport: string;
  people: number;
  stops: number;
  cuisine: string;
  activity: string;
}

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

  const insets = useSafeAreaInsets();
  const lastGenParamsRef = useRef<GenParams>({
    budget, vibe, location, transport, people, stops, cuisine, activity,
  });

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

  // Setup state (initial discovery view before questionnaire/generation)
  const [showSetup, setShowSetup] = useState(() => !params.budget && !params.vibe && !params.location);
  const [setupBudget, setSetupBudget] = useState(budget);
  const [setupPeople, setSetupPeople] = useState(people);
  const [setupVibes, setSetupVibes] = useState<string[]>(["COZY"]);
  const [setupCuisines, setSetupCuisines] = useState<string[]>([]);
  const [setupActivities, setSetupActivities] = useState<string[]>([]);
  const [locationHint, setLocationHint] = useState("");
  const [surprising, setSurprising] = useState(false);
  const [planMode, setPlanMode] = useState<"meal" | "plan">("meal");
  const [setupMealType, setSetupMealType] = useState("dinner");
  const { canUseConcierge, subscription } = useSubscription();
  // Itinerary "refine with concierge" box state.
  const [refineText, setRefineText] = useState("");
  const [refinePaywallMessage, setRefinePaywallMessage] = useState<string | null>(
    null,
  );
  const [paywallFeature, setPaywallFeature] = useState<FeatureKey | null>(null);

  useEffect(() => {
    const hasParams = Boolean(params.budget || params.vibe || params.location);
    if (hasParams) {
      // Navigated with explicit params (e.g. from Profile "Regen") — skip setup and questionnaire
      setShowSetup(false);
      setShowQuestionnaire(false);
      generate();
    } else {
      // First open of the plan tab — load saved prefs into setup UI
      loadStoredPrefs().then((prefs) => {
        setSetupBudget(prefs.budget ?? 50);
        setSetupPeople(prefs.people ?? 2);
        const savedVibes = prefs.vibes?.map((v) => v.toUpperCase()) ?? [];
        setSetupVibes(savedVibes.length ? savedVibes : ["COZY"]);
      }).catch(() => {});
      inferCurrentArea().then(setLocationHint).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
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

  async function generate(extraPrefs?: string, callParams?: GenParams) {
    if (callParams) lastGenParamsRef.current = callParams;
    const p = lastGenParamsRef.current;

    // Collect the venue names shown in the current plans so the next generation
    // avoids repeating them. Accumulate across all rounds.
    const currentVenueNames = plans.flatMap((plan) =>
      plan.itinerary.map((s) => {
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
      budget: p.budget,
      vibe: p.vibe || null,
      location: p.location || null,
      transport: p.transport,
      people: p.people,
      stops: p.stops,
      cuisine: p.cuisine || null,
    }).catch(() => {});

    try {
      const effectivePrefs = extraPrefs !== undefined ? extraPrefs : userPrefs;
      const effectiveVibe = effectivePrefs
        ? `${p.vibe}${p.vibe ? " | " : ""}${effectivePrefs}`.trim()
        : p.vibe;
      const { plans: nextPlans, skeletons: nextSkeletons } = await generateAIPlansWithSkeletons(
        p.budget,
        effectiveVibe,
        p.location,
        p.transport,
        p.people,
        p.stops,
        p.cuisine,
        p.activity,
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
        budget: p.budget,
        people: p.people,
        stops: p.stops,
      }).catch(() => {});
      successHaptic().catch(() => {});
      setScreenState("picking");
    } catch (err: any) {
      trackEvent("plan_generation_failed", {
        message: err?.message ?? "unknown",
        budget: p.budget,
        people: p.people,
        stops: p.stops,
      }).catch(() => {});
      const msg =
        err?.message ?? "Something went wrong while generating the plan.";
      setError(msg);
      // Out-of-credits → surface the paywall instead of a generic error.
      if (msg.includes("free AI credits")) {
        setPaywallFeature("ai_date_plans");
      }
      setScreenState("error");
    }
  }

  function handleRefine() {
    const text = refineText.trim();
    if (!text) return;
    tapHaptic().catch(() => {});
    if (!canUseConcierge()) {
      // Gated (Weekly, or Free out of credits) — show Tari's in-character teaser
      // right here at the moment of highest intent. No LLM call.
      setRefinePaywallMessage(
        buildConciergePaywallMessage(text, subscription.tier),
      );
      trackEvent("concierge_paywall_shown", {
        tier: subscription.tier,
        surface: "itinerary_refine",
      }).catch(() => {});
      return;
    }
    // Allowed — hand off to the concierge as a fresh conversation seeded with the request.
    setRefineText("");
    setRefinePaywallMessage(null);
    router.push({ pathname: "/concierge", params: { seed: text } });
  }

  async function reshuffleMeals() {
    if (selectedIndex == null || !skeletons[selectedIndex]) return;
    setReshuffling(true);
    setSavedPlan(null);
    setError("");
    try {
      const rp = lastGenParamsRef.current;
      const updatedPlan = await reshufflePlanMeals(skeletons[selectedIndex], {
        people: rp.people,
        budget: rp.budget,
        vibe: rp.vibe,
        cuisine: rp.cuisine,
        activity: rp.activity,
        location: rp.location,
        transport: rp.transport,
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
      const sp = lastGenParamsRef.current;
      const stored =
        savedPlan ??
        (await saveGeneratedPlan(selectedPlan, {
          budget: sp.budget,
          vibe: sp.vibe,
          location: sp.location,
          transport: sp.transport,
          people: sp.people,
          stops: sp.stops,
          cuisine: sp.cuisine,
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
    const pp = lastGenParamsRef.current;
    trackEvent("plan_poll_requested", {
      option_count: plans.length,
      people: pp.people,
      location: pp.location || null,
    }).catch(() => {});
    try {
      const poll = await createPlanPoll(plans, {
        title: `${pp.location || pp.vibe || "Crew"} plan poll`,
        question: `Vote on the move for ${pp.people === 1 ? "solo mode" : `${pp.people} people`}.`,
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
    const cp = lastGenParamsRef.current;
    tapHaptic().catch(() => {});
    await copyText(buildSplitCopyText(venue, combo, cp.people));
    trackEvent("split_copied", {
      venue,
      combo_name: combo.combo_name,
      people: cp.people,
      combo_total: combo.combo_total,
    }).catch(() => {});
    showNotice(
      "Split copied",
      `Copied ${combo.combo_name} for ${cp.people} people.`,
    );
  }

  function handleCompose() {
    const isMeal = planMode === "meal";
    const mealCravingTag = FOOD_CHIPS.find((f) => f.label.toLowerCase() === setupMealType)?.label ?? "";
    const p: GenParams = {
      budget: setupBudget,
      vibe: isMeal
        ? [setupMealType, mealCravingTag].filter(Boolean).join(", ")
        : setupVibes.join(",").toLowerCase(),
      location: locationHint,
      transport: "Own car",
      people: setupPeople,
      stops: isMeal ? 1 : 3,
      cuisine: isMeal
        ? [mealCravingTag, ...setupCuisines.map(titleCase)].filter(Boolean).join(",")
        : setupCuisines.join(",").toLowerCase(),
      activity: isMeal ? "" : setupActivities.join(",").toLowerCase(),
    };
    setShowSetup(false);
    setShowQuestionnaire(false);
    generate(undefined, p);
  }

  async function handleSurpriseMePlan() {
    setSurprising(true);
    try {
      const builtParams = await buildSurprisePlanParams();
      const p: GenParams = {
        budget: Number(builtParams.budget) || 50,
        vibe: String(builtParams.vibe || ""),
        location: String(builtParams.location || ""),
        transport: String(builtParams.transport || "Own car"),
        people: Number(builtParams.people) || 2,
        stops: Number(builtParams.stops) || 3,
        cuisine: "",
        activity: "",
      };
      successHaptic().catch(() => {});
      setShowSetup(false);
      setShowQuestionnaire(false);
      generate(undefined, p);
    } catch { } finally { setSurprising(false); }
  }

  // ── Circular icon button ──
  const circleBtn = {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    ...SOFT_SHADOW_SM,
  };

  if (showSetup) {
    const Chip = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
      <PressableScale
        onPress={onPress}
        style={{
          paddingHorizontal: 15,
          paddingVertical: 9,
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: active ? colors.textPrimary : colors.border,
          backgroundColor: active ? colors.textPrimary : colors.surface,
        }}
      >
        <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "600", color: active ? colors.background : colors.textPrimary }}>
          {label}
        </Text>
      </PressableScale>
    );

    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={{ paddingHorizontal: 20, paddingTop: insets.top + 16 }}>
            <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", letterSpacing: 2, color: colors.accent }}>
              PLAN YOUR NIGHT
            </Text>
            <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "600", color: colors.textPrimary, marginTop: 8, letterSpacing: -0.6, lineHeight: 34 }}>
              Compose{"\n"}
              <Text style={{ fontStyle: "italic", color: colors.accent }}>your evening.</Text>
            </Text>
          </View>

          {/* Smart start — hidden for now
          <Animated.View entering={FadeInDown.delay(60).springify()} style={{ paddingHorizontal: 20, marginTop: 28 }}>
            <SoftCard fill={colors.surface} contentStyle={{ padding: 20 }}>
              <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.accent, letterSpacing: 1.5, textTransform: "uppercase" }}>
                Smart start
              </Text>
              <Text style={{ fontFamily: serif, fontSize: 21, fontWeight: "600", color: colors.textPrimary, marginTop: 8, letterSpacing: -0.3 }}>
                Skip the setup
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 13, lineHeight: 20, color: colors.textSecondary, marginTop: 8 }}>
                We'll pull from your saved preferences, location and the time of day.
              </Text>
              <View style={{ flexDirection: "row", gap: 12, marginTop: 18 }}>
                <View style={{ flex: 1.15 }}>
                  <SoftCard
                    flat
                    fill={colors.accent}
                    radius={RADIUS.soft}
                    onPress={handleSurpriseMePlan}
                    contentStyle={{ padding: 15 }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Sparkles size={16} color="#FFFFFF" />
                      <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                        {surprising ? "Building…" : "Surprise me"}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: sans, fontSize: 11.5, lineHeight: 17, color: "rgba(255,255,255,0.9)", marginTop: 8 }}>
                      One tap from your defaults, area and time of day.
                    </Text>
                  </SoftCard>
                </View>
                <View style={{ flex: 1 }}>
                  <SoftCard
                    flat
                    fill={colors.background}
                    radius={RADIUS.soft}
                    borderWidth={1}
                    borderColor={colors.border}
                    onPress={() => router.push("/concierge")}
                    contentStyle={{ padding: 15 }}
                  >
                    <MessageCircleMore size={16} color={colors.accent} />
                    <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: colors.textPrimary, marginTop: 10 }}>
                      AI Concierge
                    </Text>
                    <Text style={{ fontFamily: sans, fontSize: 11.5, lineHeight: 17, color: colors.textSecondary, marginTop: 8 }}>
                      Ask in your words, drill into 2–3 routes.
                    </Text>
                  </SoftCard>
                </View>
              </View>
            </SoftCard>
          </Animated.View>
          */}

          {/* Mode toggle */}
          <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
            <SoftCard fill={colors.surface} contentStyle={{ padding: 5 }}>
              <View style={{ flexDirection: "row", gap: 5 }}>
                {([
                  { key: "meal" as const, label: "🍽  Just a meal" },
                  { key: "plan" as const, label: "🌙  Plan the night" },
                ]).map((m) => {
                  const active = planMode === m.key;
                  return (
                    <PressableScale
                      key={m.key}
                      onPress={() => setPlanMode(m.key)}
                      style={{
                        flex: 1,
                        paddingVertical: 12,
                        borderRadius: RADIUS.soft,
                        alignItems: "center",
                        backgroundColor: active ? colors.textPrimary : "transparent",
                      }}
                    >
                      <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: active ? colors.background : colors.textPrimary }}>
                        {m.label}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
            </SoftCard>
          </View>

          {/* Meal type (meal mode only) */}
          {planMode === "meal" && (
            <Animated.View entering={FadeInDown.duration(220).springify()} style={{ paddingHorizontal: 20, marginTop: 28 }}>
              <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
                What meal?
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {["Breakfast", "Lunch", "Dinner", "Snack", "Drinks"].map((meal) => {
                  const active = setupMealType === meal.toLowerCase();
                  return (
                    <Chip
                      key={meal}
                      label={meal}
                      active={active}
                      onPress={() => setSetupMealType(meal.toLowerCase())}
                    />
                  );
                })}
              </View>
            </Animated.View>
          )}

          {/* Budget */}
          <View style={{ paddingHorizontal: 20, marginTop: 32 }}>
            <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
              Set the budget
            </Text>
            <SoftCard fill={colors.surface} contentStyle={{ padding: 20 }}>
              <Text style={{ fontFamily: serif, fontSize: 34, fontWeight: "700", color: colors.textPrimary }}>
                ${setupBudget}
              </Text>
              <WebSafeSlider
                minimumValue={10}
                maximumValue={300}
                step={5}
                value={setupBudget}
                onValueChange={(v: number) => setSetupBudget(Math.round(v))}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.accent}
                style={{ width: "100%", height: 30, marginTop: 8 }}
              />
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>Easy does it</Text>
                <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>Treat yourselves</Text>
              </View>
            </SoftCard>
          </View>

          {/* Party size */}
          <View style={{ paddingHorizontal: 20, marginTop: 32 }}>
            <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
              Party size
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const active = setupPeople === n;
                return (
                  <View key={n} style={{ flex: 1 }}>
                    <SoftCard
                      flat
                      fill={active ? colors.accent : colors.surface}
                      radius={RADIUS.soft}
                      borderWidth={active ? 0 : 1}
                      borderColor={colors.border}
                      onPress={() => setSetupPeople(n)}
                      contentStyle={{ paddingVertical: 16, alignItems: "center" }}
                    >
                      <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: "700", color: active ? "#FFFFFF" : colors.textPrimary }}>
                        {n === 5 ? "5+" : String(n)}
                      </Text>
                    </SoftCard>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Vibe (plan mode only) */}
          {planMode === "plan" && (
            <Animated.View entering={FadeInDown.duration(220).springify()} style={{ paddingHorizontal: 20, marginTop: 32 }}>
              <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
                Choose the vibe
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {HOME_VIBE_LABELS.map((v) => (
                  <Chip
                    key={v}
                    label={titleCase(v)}
                    active={setupVibes.includes(v)}
                    onPress={() =>
                      setSetupVibes((prev) =>
                        prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v],
                      )
                    }
                  />
                ))}
              </View>
            </Animated.View>
          )}

          {/* Cuisines */}
          <View style={{ paddingHorizontal: 20, marginTop: 32 }}>
            <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
              Cuisines & countries
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {CUISINE_CHIPS.map((c) => (
                <Chip
                  key={c}
                  label={titleCase(c)}
                  active={setupCuisines.includes(c)}
                  onPress={() =>
                    setSetupCuisines((prev) =>
                      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
                    )
                  }
                />
              ))}
            </View>
          </View>

          {/* Craving rail (meal mode only) */}
          {planMode === "meal" && (
            <Animated.View entering={FadeInDown.duration(220).springify()} style={{ marginTop: 32 }}>
              <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3, paddingHorizontal: 20 }}>
                What are you craving?
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingHorizontal: 20, paddingBottom: 4 }}
              >
                {FOOD_CHIPS.map((chip) => {
                  const art = brandMedia.food[chip.key];
                  return (
                    <PressableScale
                      key={chip.key}
                      onPress={() => router.push(`/food-category?category=${chip.key}&budget=${setupBudget}`)}
                      style={{
                        width: 100,
                        borderRadius: RADIUS.soft,
                        backgroundColor: setupMealType === chip.label.toLowerCase() ? colors.accent : colors.surface,
                        borderWidth: 1,
                        borderColor: setupMealType === chip.label.toLowerCase() ? colors.accent : colors.border,
                        overflow: "hidden",
                        ...SOFT_SHADOW_SM,
                      }}
                    >
                      {art ? (
                        <Image
                          source={art}
                          style={{ width: 100, height: 80 }}
                          contentFit="cover"
                          transition={200}
                        />
                      ) : (
                        <View style={{ width: 100, height: 80, alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ fontSize: 36 }}>{chip.emoji}</Text>
                        </View>
                      )}
                      <Text style={{
                        fontFamily: sans,
                        fontSize: 12,
                        fontWeight: "600",
                        color: setupMealType === chip.label.toLowerCase() ? "#FFFFFF" : colors.textPrimary,
                        textAlign: "center",
                        paddingVertical: 8,
                        paddingHorizontal: 4,
                      }}>
                        {chip.label}
                      </Text>
                    </PressableScale>
                  );
                })}
              </ScrollView>
            </Animated.View>
          )}

          {/* Activities (plan mode only) */}
          {planMode === "plan" && (
            <Animated.View entering={FadeInDown.duration(220).springify()} style={{ paddingHorizontal: 20, marginTop: 32 }}>
              <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
                Activities
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {ACTIVITY_CHIPS.map((a) => (
                  <Chip
                    key={a}
                    label={titleCase(a)}
                    active={setupActivities.includes(a)}
                    onPress={() =>
                      setSetupActivities((prev) =>
                        prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
                      )
                    }
                  />
                ))}
              </View>
            </Animated.View>
          )}
        </ScrollView>

        {/* Compose footer — layout flow so it never blocks scroll */}
        <View
          style={{
            padding: 16,
            paddingBottom: Platform.OS === "ios" ? 96 : 88,
            backgroundColor: colors.surface,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            ...SOFT_SHADOW,
            shadowOffset: { width: 0, height: -6 },
          }}
        >
          <Pressable
            onPress={handleCompose}
            style={{ backgroundColor: colors.accent, borderRadius: RADIUS.xl, paddingVertical: 18, alignItems: "center", ...SOFT_SHADOW_SM, shadowColor: colors.accent, shadowOpacity: 0.4 }}
          >
            <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: "#FFFFFF", letterSpacing: 0.2 }}>
              {planMode === "meal" ? "Find a spot" : "Compose my evening"}
            </Text>
            <Text style={{ fontFamily: sans, fontSize: 11.5, color: "rgba(255,255,255,0.85)", marginTop: 3 }}>
              {planMode === "meal" ? "Best match for your meal, budget and crew" : "A full night out, built in seconds"}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (showQuestionnaire) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 170 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ paddingTop: 64, paddingHorizontal: 20 }}>
            <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.accent, letterSpacing: 2, marginBottom: 6, textTransform: "uppercase" }}>
              Before we build your night
            </Text>
            <Text style={{ fontFamily: serif, fontSize: 30, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.6, marginBottom: 8 }}>
              Lock in your <Text style={{ fontStyle: "italic", color: colors.accent }}>vibe</Text>
            </Text>
            <Text style={{ fontFamily: sans, fontSize: 13.5, color: colors.textSecondary, lineHeight: 20, marginBottom: 28 }}>
              Help the AI understand exactly what you need tonight.
            </Text>

            {VIBE_QUESTIONS.map((q) => (
              <View key={q.id} style={{ marginBottom: 26 }}>
                <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary, marginBottom: 12, letterSpacing: -0.2 }}>
                  {q.label}
                </Text>
                <View style={{ gap: 9 }}>
                  {q.options.map((opt) => {
                    const isSelected = qAnswers[q.id] === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => setQAnswers((prev) => ({ ...prev, [q.id]: opt.value }))}
                        style={{
                          borderRadius: RADIUS.soft,
                          borderWidth: isSelected ? 0 : 1,
                          borderColor: colors.border,
                          backgroundColor: isSelected ? colors.accent : colors.surface,
                          padding: 15,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          ...(isSelected ? SOFT_SHADOW_SM : {}),
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "600", color: isSelected ? "#FFFFFF" : colors.textPrimary }}>
                            {opt.label}
                          </Text>
                          <Text style={{ fontFamily: sans, fontSize: 12, color: isSelected ? "rgba(255,255,255,0.85)" : colors.textSecondary, marginTop: 2 }}>
                            {opt.sub}
                          </Text>
                        </View>
                        {isSelected && (
                          <Text style={{ fontSize: 15, color: "#FFFFFF", fontWeight: "700", marginLeft: 12 }}>✓</Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}

            {/* Free-text question */}
            <View style={{ marginBottom: 28 }}>
              <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: "600", color: colors.textPrimary, marginBottom: 6, letterSpacing: -0.2 }}>
                Anything else we should know?
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, marginBottom: 12, lineHeight: 18 }}>
                Dietary needs, a special occasion, a craving — the AI listens.
              </Text>
              <TextInput
                value={qCustomText}
                onChangeText={setQCustomText}
                placeholder="e.g. vegetarian only, celebrating a birthday, craving something spicy…"
                placeholderTextColor={colors.textSecondary}
                multiline
                numberOfLines={3}
                style={{
                  fontFamily: sans,
                  fontSize: 13.5,
                  color: colors.textPrimary,
                  borderRadius: RADIUS.soft,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  padding: 15,
                  minHeight: 84,
                  textAlignVertical: "top",
                }}
              />
            </View>
          </View>
        </ScrollView>

        {/* Sticky footer — sits above the floating tab bar */}
        <View
          style={{
            position: "absolute",
            bottom: Platform.OS === "ios" ? 96 : 88,
            left: 0,
            right: 0,
            padding: 16,
            paddingBottom: 16,
            backgroundColor: colors.surface,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            gap: 8,
            ...SOFT_SHADOW,
            shadowOffset: { width: 0, height: -6 },
          }}
        >
          <Pressable
            onPress={() => handleQuestionnaireSubmit(false)}
            style={{ backgroundColor: colors.accent, borderRadius: RADIUS.xl, paddingVertical: 17, alignItems: "center", ...SOFT_SHADOW_SM, shadowColor: colors.accent, shadowOpacity: 0.4 }}
          >
            <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "600", color: "#FFFFFF" }}>
              Lock it in →
            </Text>
          </Pressable>
          <Pressable onPress={() => handleQuestionnaireSubmit(true)} style={{ alignItems: "center", paddingVertical: 8 }}>
            <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }}>
              Skip — just build my night
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (screenState === "generating") {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingHorizontal: 20, paddingTop: 80 }}>
        <Animated.View entering={FadeIn.duration(1000)}>
          <Text style={{ fontFamily: serif, fontSize: 28, fontWeight: "600", color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 }}>
            Building your night
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 10, textAlign: "center", lineHeight: 20 }}>
            Pulling venue context, pricing and route patterns — composing three distinct routes before the reveal.
          </Text>
          <View style={{ marginTop: 30, gap: 14, width: "100%" }}>
            <ShimmerSkeleton height={92} radius={RADIUS.xl} />
            <ShimmerSkeleton height={170} radius={RADIUS.xl} />
            <ShimmerSkeleton height={170} radius={RADIUS.xl} />
          </View>
        </Animated.View>
      </View>
    );
  }

  if (screenState === "error") {
    const isQuotaError = error.includes("free AI credits");
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
        <SoftCard fill={colors.surface} contentStyle={{ padding: 32, alignItems: "center", width: "100%" }}>
          <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary }}>
            {isQuotaError ? "You're out of free credits" : "Something went wrong"}
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 8, textAlign: "center", lineHeight: 19 }}>
            {error}
          </Text>
          <Pressable
            onPress={() => (isQuotaError ? setPaywallFeature("ai_date_plans") : generate())}
            style={{ backgroundColor: colors.accent, borderRadius: RADIUS.soft, paddingHorizontal: 26, paddingVertical: 13, marginTop: 18 }}
          >
            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
              {isQuotaError ? "Upgrade to keep planning" : "Try again"}
            </Text>
          </Pressable>
          <Pressable onPress={() => { setShowSetup(true); setShowQuestionnaire(true); setPlans([]); setError(""); }} style={{ marginTop: 14 }}>
            <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }}>
              Start over
            </Text>
          </Pressable>
        </SoftCard>

        <PaywallModal
          visible={paywallFeature !== null}
          feature={paywallFeature ?? undefined}
          onDismiss={() => setPaywallFeature(null)}
        />
      </View>
    );
  }

  if (screenState === "picking") {
    const isOfflineMode = plans.some((plan) => plan.mode === "offline");

    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ConfettiBurst runKey={confettiKey} />
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable onPress={() => { setShowSetup(true); setShowQuestionnaire(true); setPlans([]); }} style={circleBtn}>
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: serif, fontSize: 24, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.4 }}>
                Pick your night
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                ${lastGenParamsRef.current.budget} · {lastGenParamsRef.current.people === 1 ? "1 person" : `${lastGenParamsRef.current.people} people`} · {lastGenParamsRef.current.stops === 1 ? "1 stop" : `${lastGenParamsRef.current.stops} stops`}
              </Text>
            </View>
            <Pressable onPress={() => generate()} style={circleBtn}>
              <RefreshCw size={16} color={colors.textPrimary} />
            </Pressable>
          </View>

          {isOfflineMode ? (
            <View style={{ marginHorizontal: 20, marginBottom: 16, borderRadius: RADIUS.pill, backgroundColor: "rgba(125,155,132,0.16)", paddingHorizontal: 14, paddingVertical: 8, alignSelf: "flex-start" }}>
              <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "600", color: "#56745d" }}>
                Offline estimate mode
              </Text>
            </View>
          ) : null}

          <View style={{ marginHorizontal: 20, marginBottom: 18 }}>
            <SoftCard fill={colors.surface} contentStyle={{ padding: 16 }}>
              <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: colors.textPrimary, marginBottom: 6 }}>
                Planning as a group?
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, lineHeight: 19, marginBottom: 13 }}>
                Turn these 3 routes into one poll link and let everyone vote in WhatsApp or iMessage before anyone moves.
              </Text>
              <Pressable
                onPress={handleCreatePoll}
                disabled={creatingPoll || plans.length === 0}
                style={{ backgroundColor: colors.accent, borderRadius: RADIUS.soft, paddingVertical: 13, alignItems: "center", opacity: creatingPoll ? 0.7 : 1 }}
              >
                <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  {creatingPoll ? "Building poll…" : "Create group poll"}
                </Text>
              </Pressable>
            </SoftCard>
          </View>

          {error ? (
            <View style={{ marginHorizontal: 20, marginBottom: 16, borderRadius: RADIUS.soft, backgroundColor: "rgba(201,110,63,0.1)", padding: 14 }}>
              <Text style={{ fontFamily: sans, fontSize: 12.5, color: "#b4541f" }}>{error}</Text>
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
              style={{ marginHorizontal: 20, marginBottom: 16 }}
            >
              <View style={{ borderRadius: RADIUS.xl, backgroundColor: colors.surface, ...SOFT_SHADOW }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                    <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
                        {String.fromCharCode(65 + index)}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "600", color: colors.textPrimary, flex: 1, letterSpacing: -0.2 }} numberOfLines={1}>
                      {plan.plan_title}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary }}>›</Text>
                </View>

                <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
                  <Text style={{ fontFamily: serif, fontSize: 13, color: colors.textSecondary, fontStyle: "italic" }}>
                    {plan.tagline}
                  </Text>
                </View>

                <View style={{ padding: 16, gap: 7 }}>
                  {plan.itinerary.map((item, itemIndex) => (
                    <View key={`${item.location}-${itemIndex}`} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>
                        {itemIndex + 1}. {item.location}
                      </Text>
                      <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textPrimary, fontWeight: "700" }}>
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
      <ScrollView contentContainerStyle={{ paddingBottom: 190 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 20, paddingTop: 60, marginBottom: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: reshuffling ? colors.textSecondary : colors.accent, letterSpacing: 1.5, textTransform: "uppercase" }}>
                {reshuffling ? "Reshuffling meals…" : "Your curated route"}
              </Text>
              <Text style={{ fontFamily: serif, fontSize: 27, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.5, marginTop: 4 }}>
                The night, composed
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable onPress={() => setScreenState("picking")} style={circleBtn}>
                <ArrowLeft size={16} color={colors.textPrimary} />
              </Pressable>
              <Pressable onPress={reshuffleMeals} disabled={reshuffling} style={{ ...circleBtn, opacity: reshuffling ? 0.5 : 1 }}>
                <RefreshCw size={16} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            {savedPlan ? (
              <View style={{ borderRadius: RADIUS.pill, backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 6 }}>
                <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "600", color: "#FFFFFF" }}>
                  Saved to My Plans
                </Text>
              </View>
            ) : null}
            {selectedPlan.mode === "offline" ? (
              <View style={{ borderRadius: RADIUS.pill, backgroundColor: "rgba(125,155,132,0.16)", paddingHorizontal: 12, paddingVertical: 6 }}>
                <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "600", color: "#56745d" }}>
                  Offline estimate mode
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {reshuffling ? (
            <View style={{ gap: 14 }}>
              {selectedPlan.itinerary.map((_, i) => (
                <ShimmerSkeleton key={i} height={200} radius={RADIUS.xl} />
              ))}
            </View>
          ) : (
            <RouteTimeline
              stops={selectedPlan.itinerary}
              people={lastGenParamsRef.current.people}
              onCopySplit={handleCopySplit}
            />
          )}
        </View>

        <View style={{ alignItems: "center", marginTop: 36 }}>
          <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 10 }}>
            Total for the night
          </Text>
          <View style={{ backgroundColor: colors.surface, borderRadius: RADIUS.xl, paddingVertical: 14, paddingHorizontal: 38, ...SOFT_SHADOW }}>
            <Text style={{ fontFamily: serif, fontSize: 46, fontWeight: "700", color: colors.accent }}>
              ${selectedPlan.total_estimated_spend}
            </Text>
          </View>
        </View>

        {selectedPlan.pro_tip ? (
          <View style={{ marginHorizontal: 20, marginTop: 24 }}>
            <SoftCard fill="rgba(125,155,132,0.14)" flat contentStyle={{ padding: 16 }}>
              <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: "#56745d", letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 }}>
                Pro tip
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textPrimary, lineHeight: 20 }}>
                {selectedPlan.pro_tip}
              </Text>
            </SoftCard>
          </View>
        ) : null}

        {error ? (
          <View style={{ marginHorizontal: 20, marginTop: 16, borderRadius: RADIUS.soft, backgroundColor: "rgba(201,110,63,0.1)", padding: 14 }}>
            <Text style={{ fontFamily: sans, fontSize: 12.5, color: "#b4541f" }}>{error}</Text>
          </View>
        ) : null}

        {/* Refine with the concierge — the upsell at the moment of highest intent */}
        <View style={{ marginHorizontal: 20, marginTop: 30 }}>
          <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.textSecondary, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 10 }}>
            Don't like this?
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 8,
              backgroundColor: colors.surface,
              borderRadius: RADIUS.xxl,
              borderWidth: 1,
              borderColor: colors.border,
              paddingLeft: 16,
              paddingRight: 6,
              paddingVertical: 6,
              ...SOFT_SHADOW_SM,
            }}
          >
            <TextInput
              value={refineText}
              onChangeText={setRefineText}
              placeholder="Tell the concierge what to change…"
              placeholderTextColor={colors.textSecondary}
              multiline
              style={{
                flex: 1,
                maxHeight: 100,
                color: colors.textPrimary,
                fontFamily: sans,
                fontSize: 14,
                lineHeight: 20,
                paddingVertical: 8,
                borderWidth: 0,
                outlineStyle: "none",
              } as any}
            />
            <Pressable
              onPress={handleRefine}
              disabled={refineText.trim().length === 0}
              hitSlop={6}
              style={{
                width: 40,
                height: 40,
                borderRadius: RADIUS.pill,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: refineText.trim().length ? colors.accent : colors.border,
              }}
            >
              <MessageCircleMore size={18} color={refineText.trim().length ? "#FFFFFF" : colors.textSecondary} strokeWidth={2.2} />
            </Pressable>
          </View>

          {refinePaywallMessage ? (
            <View style={{ marginTop: 12, borderRadius: RADIUS.xl, backgroundColor: colors.surface, padding: 14, ...SOFT_SHADOW_SM }}>
              <Text style={{ fontFamily: sans, fontSize: 13, lineHeight: 19, color: colors.textPrimary }}>
                {refinePaywallMessage}
              </Text>
              <Pressable
                onPress={() => setPaywallFeature("concierge_chat")}
                style={{ flexDirection: "row", alignItems: "center", gap: 7, marginTop: 12, alignSelf: "flex-start", borderRadius: RADIUS.pill, backgroundColor: colors.accent, paddingHorizontal: 16, paddingVertical: 9 }}
              >
                <Sparkles size={13} color="#FFFFFF" strokeWidth={2.2} />
                <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "700", color: "#FFFFFF" }}>
                  Unlock the concierge
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          padding: 16,
          paddingBottom: 26,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          gap: 8,
          ...SOFT_SHADOW,
          shadowOffset: { width: 0, height: -6 },
        }}
      >
        <View style={{ flexDirection: "row", gap: 10 }}>
          <AnimatedPressable
            onPress={() => handleSavePlan(false)}
            style={{ flex: 1, backgroundColor: colors.accent, borderRadius: RADIUS.soft, paddingVertical: 16, alignItems: "center", opacity: saving ? 0.7 : 1 }}
          >
            <Text style={{ fontFamily: sans, fontSize: 13.5, fontWeight: "700", color: "#FFFFFF" }}>
              {saving ? "Saving…" : savedPlan ? "Saved ✓" : "Save plan"}
            </Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => handleSavePlan(true)}
            style={{ flex: 1, backgroundColor: colors.background, borderRadius: RADIUS.soft, paddingVertical: 16, alignItems: "center", borderWidth: 1, borderColor: colors.border, opacity: saving ? 0.7 : 1 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Share2 size={15} color={colors.accent} />
              <Text style={{ fontFamily: sans, fontSize: 13.5, fontWeight: "700", color: colors.textPrimary }}>
                Share link
              </Text>
            </View>
          </AnimatedPressable>
        </View>

        <Pressable onPress={() => router.push("/profile")} style={{ alignItems: "center", paddingVertical: 4 }}>
          <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }}>
            Open My Plans
          </Text>
        </Pressable>
      </View>

      <PaywallModal
        visible={paywallFeature !== null}
        feature={paywallFeature ?? undefined}
        onDismiss={() => setPaywallFeature(null)}
      />
    </View>
  );
}

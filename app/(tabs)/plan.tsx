import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, RefreshCw } from "lucide-react-native"; // + MessageCircleMore when concierge returns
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
import { ReportAiButton } from "@/components/ReportAiButton";
import { trackEvent } from "@/lib/analytics";
import {
  generateAIPlansWithSkeletons,
  reshufflePlanMeals,
  type AIPlan,
  type ItineraryPlanSkeleton,
} from "@/lib/ai-planner";
import {
  buildShareUrl,
  openShareSheet,
  saveGeneratedPlan,
  trackSharedPlan,
  type SavedPlanRecord,
} from "@/lib/plans";
import { openPlanCalendarDraft } from "@/lib/calendar";
import { successHaptic, tapHaptic } from "@/lib/haptics";
import { getCalendarSyncEnabled } from "@/lib/user-settings";
import { RouteTimeline, SoftCard, PressableScale, DesktopContainer } from "@/components/ui";
import { WebSafeSlider } from "@/components/WebSafeSlider";
import { serif, sans, RADIUS, SOFT_SHADOW, SOFT_SHADOW_SM, DESKTOP_BREAKPOINT } from "@/lib/design";
import { inferCurrentArea, loadStoredPrefs } from "@/lib/concierge";
import { getPlanTagCounts, type PlanTagCounts } from "@/lib/restaurants";
import { HOME_VIBE_LABELS } from "@/lib/vibes";
import { Image } from "expo-image";
import { brandMedia } from "@/lib/brand-assets";
import { CreditsModal } from "@/components/CreditsModal";
import { SignInPrompt } from "@/components/SignInPrompt";

const CUISINE_CHIPS = [
  "CHINESE", "THAI", "INDIAN", "MEXICAN", "PORTUGUESE",
  "JAPANESE", "GREEK", "TURKISH", "ITALIAN", "ZIMBABWEAN",
  "SPANISH", "FRENCH", "FUSION", "GRILLS", "CAFE", "BAKERY", "DESSERTS",
];
const ACTIVITY_CHIPS = [
  "MOVIES", "PARK", "PAINTING", "ROLLER SKATING", "BOWLING", "LIVE MUSIC",
  "GAMES", "OUTDOOR ADVENTURE",
];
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
  /** Meal being planned — "breakfast" | "lunch" | "dinner" | ... ("dinner" for a night out). */
  mealType: string;
  /** Hard radius handed over from the map tab. Kept on every regenerate so the
   *  exclusion loop can't wander outside the circle the user drew. */
  near?: { lat: number; lng: number; radiusKm: number };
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

export default function PlanScreen() {
  const { colors } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && screenWidth >= DESKTOP_BREAKPOINT;
  const { user, authLoading } = useAuth();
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
  // Multi-stop route params are an evening out unless told otherwise.
  const mealType = (params.mealType as string) || "dinner";
  // Radius handed over from the map tab — all three or none.
  const near = useMemo(() => {
    const lat = Number(params.lat);
    const lng = Number(params.lng);
    const radiusKm = Number(params.radiusKm);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !(radiusKm > 0)) {
      return undefined;
    }
    return { lat, lng, radiusKm };
  }, [params.lat, params.lng, params.radiusKm]);

  const insets = useSafeAreaInsets();
  const lastGenParamsRef = useRef<GenParams>({
    budget, vibe, location, transport, people, stops, cuisine, activity, mealType, near,
  });

  const [screenState, setScreenState] = useState<
    "generating" | "picking" | "viewing" | "error"
  >("generating");
  const [plans, setPlans] = useState<AIPlan[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [seenVenueNames, setSeenVenueNames] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedPlan, setSavedPlan] = useState<SavedPlanRecord | null>(null);
  const [skeletons, setSkeletons] = useState<ItineraryPlanSkeleton[]>([]);
  const [reshuffling, setReshuffling] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  // True between the deterministic draft landing and the AI copy pass finishing.
  const [polishing, setPolishing] = useState(false);
  // Bumped per generate() call so a stale run's draft/result can't overwrite a
  // newer one — the polish pass outlives a "regenerate" tap by ~a minute.
  const runIdRef = useRef(0);
  // Setup state (initial discovery view before generation)
  const [showSetup, setShowSetup] = useState(() => !params.budget && !params.vibe && !params.location);
  const [setupBudget, setSetupBudget] = useState(budget);
  const [setupPeople, setSetupPeople] = useState(people);
  const [setupVibes, setSetupVibes] = useState<string[]>(["COZY"]);
  const [setupCuisines, setSetupCuisines] = useState<string[]>([]);
  const [setupActivities, setSetupActivities] = useState<string[]>([]);
  const [locationHint, setLocationHint] = useState("");
  const [setupMealType, setSetupMealType] = useState("dinner");
  const [showCreditsModal, setShowCreditsModal] = useState(false);
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);
  // A radius drawn on the map rides in on the route params and then sticks — the
  // plan tab stays mounted, so a circle drawn once silently bounded every later
  // generation (that's how "Chinese + a cinema" came back as pizza and chicken:
  // neither exists inside 3 km of town). Show it, and let it be switched off.
  const [useRadius, setUseRadius] = useState(true);
  const activeNear = useRadius ? near : undefined;
  // How many venues sit behind each chip in the pool this generation would draw
  // from. Null until loaded (and on failure) — chips fail OPEN, never blocked by
  // a slow fetch.
  const [tagCounts, setTagCounts] = useState<PlanTagCounts | null>(null);

  // Keyed off the param VALUES, not mount: the plan tab stays mounted once
  // visited, so a mount-only effect ignored every later hand-off from the map
  // (tweak the radius, tap generate again → stale plans). `run` is a per-tap
  // nonce so re-sending identical settings still counts as a new request.
  const paramKey = [
    params.budget, params.vibe, params.location, params.transport, params.people,
    params.stops, params.cuisine, params.activity, params.mealType,
    params.lat, params.lng, params.radiusKm, params.run,
  ].map((v) => v ?? "").join("|");
  const initKeyRef = useRef<string | null>(null);

  useEffect(() => {
    // `generate` bails to the sign-in prompt while `user` is still null, and
    // this only fires once per param set — so wait for the session. On web it
    // has already resolved by mount; native reads it out of the keystore.
    if (authLoading) return;
    if (initKeyRef.current === paramKey) return;
    initKeyRef.current = paramKey;
    const hasParams = Boolean(params.budget || params.vibe || params.location);
    if (hasParams) {
      // Navigated with explicit params (e.g. from Profile "Regen") — skip setup.
      // Passed explicitly rather than via lastGenParamsRef, which still holds
      // the PREVIOUS hand-off's values on a repeat visit.
      setShowSetup(false);
      generate({
        budget, vibe, location, transport, people, stops, cuisine, activity, mealType, near,
      });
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
  }, [paramKey, authLoading]);

  // Re-counted when the radius is toggled: "Movies" is real city-wide (2 cinemas)
  // and empty inside 3 km of town, and the chip has to say which one it is.
  useEffect(() => {
    if (!showSetup) return;
    let alive = true;
    getPlanTagCounts(activeNear)
      .then((counts) => { if (alive) setTagCounts(counts); })
      .catch(() => {});
    return () => { alive = false; };
  // Fields, not the object: `activeNear` is rebuilt every render, so depending on
  // it would refetch the whole pool on each keystroke-sized state change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSetup, activeNear?.lat, activeNear?.lng, activeNear?.radiusKm]);

  // Drop selections the current pool can't serve — leaving a chip lit while the
  // planner ignores it is the exact silence this screen is meant to end.
  useEffect(() => {
    if (!tagCounts) return;
    const keep = (bucket: Record<string, number>) => (label: string) =>
      (bucket[label.toLowerCase()] ?? 0) > 0;
    setSetupCuisines((prev) => prev.filter(keep(tagCounts.cuisines)));
    setSetupActivities((prev) => prev.filter(keep(tagCounts.activities)));
    setSetupVibes((prev) => prev.filter(keep(tagCounts.vibes)));
  }, [tagCounts]);

  const selectedPlan = useMemo(
    () => (selectedIndex == null ? null : (plans[selectedIndex] ?? null)),
    [plans, selectedIndex],
  );

  // Generation-wide, so any skeleton carries the same list.
  const planNotes = skeletons[0]?.notes ?? [];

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

  async function generate(callParams?: GenParams) {
    // Guests browse the setup freely; generating is members-only.
    // Guarded here (not per-handler) so the deep-link params path is covered too.
    if (!user) {
      setShowSetup(true);
      setShowSignInPrompt(true);
      return;
    }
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

    const runId = ++runIdRef.current;
    let drafted = false;

    setScreenState("generating");
    setPolishing(true);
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
      const { plans: nextPlans, skeletons: nextSkeletons } = await generateAIPlansWithSkeletons(
        p.budget,
        p.vibe,
        p.location,
        p.transport,
        p.people,
        p.stops,
        p.cuisine,
        p.activity,
        exclusions.length ? exclusions : undefined,
        { mealType: p.mealType || "dinner", near: p.near },
        // Draft: venues, times, prices and budget fit are already final here.
        // Reveal them now rather than holding the screen for the ~35-55s copy
        // pass — indices match the final array, so a pick made against the
        // draft still points at the same night once the polish swaps in.
        ({ plans: draftPlans, skeletons: draftSkeletons }) => {
          if (runId !== runIdRef.current) return;
          drafted = true;
          setPlans(draftPlans);
          setSkeletons(draftSkeletons);
          setConfettiKey(Date.now());
          successHaptic().catch(() => {});
          setScreenState("picking");
        },
      );
      if (runId !== runIdRef.current) return;
      setPlans(nextPlans);
      setSkeletons(nextSkeletons);
      trackEvent("plan_generation_completed", {
        result_count: nextPlans.length,
        contains_offline_mode: nextPlans.some(
          (plan) => plan.mode === "offline",
        ),
        budget: p.budget,
        people: p.people,
        stops: p.stops,
      }).catch(() => {});
      // The offline fallback never drafts — it's instant, so celebrate here.
      if (!drafted) {
        setConfettiKey(Date.now());
        successHaptic().catch(() => {});
      }
      setScreenState("picking");
    } catch (err: any) {
      if (runId !== runIdRef.current) return;
      trackEvent("plan_generation_failed", {
        message: err?.message ?? "unknown",
        budget: p.budget,
        people: p.people,
        stops: p.stops,
      }).catch(() => {});
      const raw = err?.message ?? "";
      const msg =
        raw === "RADIUS_EMPTY"
          ? `No venues within ${p.near?.radiusKm ?? 0} km of you — widen the radius on the map and try again.`
          : raw || "Something went wrong while generating the plan.";
      setError(msg);
      // Out-of-credits → explain the daily allowance instead of a generic error.
      if (msg.includes("out of AI credits")) {
        setShowCreditsModal(true);
      }
      setScreenState("error");
    } finally {
      if (runId === runIdRef.current) setPolishing(false);
    }
  }

  async function reshuffleMeals() {
    if (selectedIndex == null || !skeletons[selectedIndex]) return;
    setReshuffling(true);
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
        context: { mealType: rp.mealType || "dinner" },
      });
      // Only now is the saved copy stale — a failed shuffle leaves the saved
      // plan exactly as it was, badge and all.
      setSavedPlan(null);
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

  async function requireSignedIn(_message: string): Promise<boolean> {
    if (user) return true;
    setShowSignInPrompt(true);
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

  function handleCompose() {
    const p: GenParams = {
      budget: setupBudget,
      vibe: [setupVibes.join(",").toLowerCase(), setupMealType].filter(Boolean).join(", "),
      location: locationHint,
      transport: "Own car",
      people: setupPeople,
      // Picking an activity turns the meal into a two-stop outing (meal + activity).
      stops: setupActivities.length ? 2 : 1,
      cuisine: setupCuisines.map(titleCase).join(","),
      activity: setupActivities.join(",").toLowerCase(),
      mealType: setupMealType,
      near: activeNear,
    };
    setShowSetup(false);
    generate(p);
  }

  // ponytail: concierge is off — handoff disabled with its CTA below.
  // Bigger nights (3+ stops) are the concierge's job — hand over the current
  // selections as a seed message so Tari starts with full context.
  // function handleBigNight() {
  //   const parts = [
  //     `Plan me a night out for ${setupPeople} ${setupPeople === 1 ? "person" : "people"} with a total budget of $${setupBudget}`,
  //   ];
  //   if (setupVibes.length) parts.push(`${setupVibes.join(", ").toLowerCase()} vibe`);
  //   if (setupCuisines.length) parts.push(`cuisines: ${setupCuisines.map(titleCase).join(", ")}`);
  //   if (setupActivities.length) parts.push(`activities: ${setupActivities.join(", ").toLowerCase()}`);
  //   const seed = `${parts.join(", ")} — I want to hit at least 3 different spots.`;
  //   router.push({ pathname: "/concierge", params: { seed } });
  // }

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

  // Rendered in every branch a guest gate can fire from (setup, questionnaire, main).
  const signInPromptEl = (
    <SignInPrompt
      visible={showSignInPrompt}
      onDismiss={() => setShowSignInPrompt(false)}
    />
  );

  if (showSetup) {
    const Chip = ({ label, active, onPress, disabled }: { label: string; active: boolean; onPress: () => void; disabled?: boolean }) => (
      <PressableScale
        onPress={onPress}
        disabled={disabled}
        style={{
          paddingHorizontal: 15,
          paddingVertical: 9,
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: active ? colors.textPrimary : colors.border,
          backgroundColor: active ? colors.textPrimary : colors.surface,
          opacity: disabled ? 0.32 : 1,
        }}
      >
        <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "600", color: active ? colors.background : colors.textPrimary }}>
          {label}
        </Text>
      </PressableScale>
    );

    /** Nothing behind this chip in the pool the planner would use. Unknown counts
     *  (still loading, or the fetch failed) leave every chip tappable. */
    const empty = (bucket: keyof PlanTagCounts, label: string) =>
      !!tagCounts && (tagCounts[bucket][label.toLowerCase()] ?? 0) === 0;
    const anyEmpty =
      !!tagCounts &&
      [
        ...CUISINE_CHIPS.map((c) => empty("cuisines", c)),
        ...ACTIVITY_CHIPS.map((a) => empty("activities", a)),
        ...HOME_VIBE_LABELS.map((v) => empty("vibes", v)),
      ].some(Boolean);

    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 220 }}
          showsVerticalScrollIndicator={false}
        >
          <DesktopContainer>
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

          {anyEmpty ? (
            <View style={{ paddingHorizontal: 20, marginTop: 18 }}>
              <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, lineHeight: 18 }}>
                Dimmed chips have no venues {activeNear ? `within ${activeNear.radiusKm} km` : "in the guide"} yet.
              </Text>
            </View>
          ) : null}

          {/* Active map radius — the one filter the user didn't set on this screen */}
          {near ? (
            <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
              <SoftCard
                flat
                fill={useRadius ? "rgba(201,110,63,0.1)" : colors.surface}
                onPress={() => setUseRadius((v) => !v)}
                contentStyle={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textPrimary, flex: 1 }}>
                  {useRadius
                    ? `Only searching within ${near.radiusKm} km of your map pin`
                    : "Searching all of Harare"}
                </Text>
                <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: colors.accent }}>
                  {useRadius ? "SEARCH EVERYWHERE" : "USE MY RADIUS"}
                </Text>
              </SoftCard>
            </View>
          ) : null}

          {/* Meal type */}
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

          {/* Vibe */}
            <Animated.View entering={FadeInDown.duration(220).springify()} style={{ paddingHorizontal: 20, marginTop: 32 }}>
              <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
                Choose the vibe
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {HOME_VIBE_LABELS.map((v) => (
                  <Chip
                    key={v}
                    label={titleCase(v)}
                    disabled={empty("vibes", v)}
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
                  disabled={empty("cuisines", c)}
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

          {/* Craving rail */}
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
                      onPress={() => {
                        if (!user) {
                          setShowSignInPrompt(true);
                          return;
                        }
                        router.push(`/food-category?category=${chip.key}&budget=${setupBudget}`);
                      }}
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

          {/* Activities */}
            <Animated.View entering={FadeInDown.duration(220).springify()} style={{ paddingHorizontal: 20, marginTop: 32 }}>
              <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary, marginBottom: 14, letterSpacing: -0.3 }}>
                Activities
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {ACTIVITY_CHIPS.map((a) => (
                  <Chip
                    key={a}
                    label={titleCase(a)}
                    disabled={empty("activities", a)}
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

          {/* Bigger night? → concierge (ponytail: hidden while concierge is off)
          <View style={{ paddingHorizontal: 20, marginTop: 32 }}>
            <SoftCard fill={colors.surface} onPress={handleBigNight} contentStyle={{ padding: 18 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                  <MessageCircleMore size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.2 }}>
                    Planning a bigger night?
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, marginTop: 3, lineHeight: 18 }}>
                    Tari drafts multi-stop nights — 3+ spots on your vibe and budget.
                  </Text>
                </View>
                <Text style={{ fontFamily: sans, fontSize: 16, color: colors.accent }}>→</Text>
              </View>
            </SoftCard>
          </View>
          */}
          </DesktopContainer>
        </ScrollView>

        {/* Compose button — floating above the tab bar */}
        <View
          style={{
            position: "absolute",
            bottom: Platform.OS === "ios" ? 120 : 100,
            left: 0,
            right: 0,
            alignItems: "center",
            pointerEvents: "box-none",
          } as any}
        >
          <Pressable
            onPress={handleCompose}
            style={{ backgroundColor: colors.accent, borderRadius: RADIUS.xxl, paddingVertical: 11, paddingHorizontal: 0, width: 340, alignItems: "center", ...SOFT_SHADOW_SM, shadowColor: colors.accent, shadowOpacity: 0.5 }}
          >
            <Text style={{ fontFamily: serif, fontSize: 15, fontWeight: "600", color: "#FFFFFF", letterSpacing: 0.2 }}>
              {setupActivities.length ? "Compose my evening" : "Find a spot"}
            </Text>
          </Pressable>
        </View>
        {signInPromptEl}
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
    const isQuotaError = error.includes("out of AI credits");
    const isNoInternet = error === "CONNECTIVITY_NO_INTERNET";
    const isPoorConnection = error === "CONNECTIVITY_POOR";

    const errorTitle = isQuotaError
      ? "Out of credits for today"
      : isNoInternet
      ? "No internet connection"
      : isPoorConnection
      ? "Connection too slow"
      : "Something went wrong";

    const errorMessage = isQuotaError
      ? error
      : isNoInternet
      ? "Connect to the internet and try again."
      : isPoorConnection
      ? "Your connection seems slow. Check your network and try again."
      : error;

    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
        <SoftCard fill={colors.surface} contentStyle={{ padding: 32, alignItems: "center", width: "100%" }}>
          <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary }}>
            {errorTitle}
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 8, textAlign: "center", lineHeight: 19 }}>
            {errorMessage}
          </Text>
          <Pressable
            onPress={() => (isQuotaError ? setShowCreditsModal(true) : generate())}
            style={{ backgroundColor: colors.accent, borderRadius: RADIUS.soft, paddingHorizontal: 26, paddingVertical: 13, marginTop: 18 }}
          >
            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
              {isQuotaError ? "When do credits refill?" : "Try again"}
            </Text>
          </Pressable>
          <Pressable onPress={() => { setShowSetup(true); setPlans([]); setError(""); }} style={{ marginTop: 14 }}>
            <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }}>
              Start over
            </Text>
          </Pressable>
        </SoftCard>

        <CreditsModal
          visible={showCreditsModal}
          onDismiss={() => setShowCreditsModal(false)}
        />
      </View>
    );
  }

  if (screenState === "picking") {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ConfettiBurst runKey={confettiKey} />
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable onPress={() => { setShowSetup(true); setPlans([]); }} style={circleBtn}>
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: serif, fontSize: 24, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.4 }}>
                Pick your night
              </Text>
              <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                ${lastGenParamsRef.current.budget} · {lastGenParamsRef.current.people === 1 ? "1 person" : `${lastGenParamsRef.current.people} people`} · {lastGenParamsRef.current.stops === 1 ? "1 stop" : `${lastGenParamsRef.current.stops} stops`}{lastGenParamsRef.current.near ? ` · within ${lastGenParamsRef.current.near.radiusKm} km` : ""}
              </Text>
              {polishing ? (
                <Text style={{ fontFamily: sans, fontSize: 11.5, color: colors.textSecondary, marginTop: 3, opacity: 0.75 }}>
                  Venues are locked in — still writing the meals
                </Text>
              ) : null}
            </View>
            <Pressable onPress={() => generate()} style={circleBtn}>
              <RefreshCw size={16} color={colors.textPrimary} />
            </Pressable>
          </View>

          {error ? (
            <View style={{ marginHorizontal: 20, marginBottom: 16, borderRadius: RADIUS.soft, backgroundColor: "rgba(201,110,63,0.1)", padding: 14 }}>
              <Text style={{ fontFamily: sans, fontSize: 12.5, color: "#b4541f" }}>{error}</Text>
            </View>
          ) : null}

          {/* What the picks couldn't honour. The selector is best-effort by
              design; saying so is what turns "random results" into an answer. */}
          {planNotes.length ? (
            <View style={{ marginHorizontal: 20, marginBottom: 16, borderRadius: RADIUS.soft, backgroundColor: colors.surface, padding: 14, gap: 6, ...SOFT_SHADOW_SM }}>
              {planNotes.map((note, i) => (
                <Text key={i} style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, lineHeight: 18 }}>
                  {note.text}
                </Text>
              ))}
              {planNotes.some((n) => n.fix === "widen") ? (
                <Pressable
                  onPress={() => {
                    setUseRadius(false);
                    generate({ ...lastGenParamsRef.current, near: undefined });
                  }}
                  style={{ alignSelf: "flex-start", marginTop: 4 }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "700", color: colors.accent }}>
                    Search all of Harare instead →
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {plans.map((plan, index) => (
            <AnimatedPressable
              // Index, not title: the polish pass rewrites plan_title, and a
              // changing key would remount the card and replay its entrance.
              key={`plan-${index}`}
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

                <View style={{ padding: 16, gap: 10 }}>
                  {plan.itinerary.map((item, itemIndex) => (
                    <View key={`${item.location}-${itemIndex}`}>
                      <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }} numberOfLines={1}>
                        {itemIndex + 1}. {item.location}
                      </Text>
                      {/* Why this venue: the same tags the chips are scored on,
                          plus what the stop costs. Without it a pick is just a
                          name the user has to go and look up. */}
                      <Text style={{ fontFamily: sans, fontSize: 11, color: colors.accent, marginTop: 2 }} numberOfLines={1}>
                        {[
                          ...(item.venue_tags ?? []).map(titleCase),
                          item.is_activity ? item.cost_note ?? `$${item.estimated_cost_usd}` : `~$${item.estimated_cost_usd}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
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
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <DesktopContainer>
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

          {savedPlan ? (
            <View style={{ marginTop: 12 }}>
              <View style={{ borderRadius: RADIUS.pill, backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 6, alignSelf: "flex-start" }}>
                <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "600", color: "#FFFFFF" }}>
                  Saved to My Plans
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Above the timeline: a failed shuffle has to be visible from where the
            refresh button is, not three screens down past the total. */}
        {error ? (
          <View style={{ marginHorizontal: 20, marginBottom: 14, borderRadius: RADIUS.soft, backgroundColor: "rgba(201,110,63,0.1)", padding: 14 }}>
            <Text style={{ fontFamily: sans, fontSize: 12.5, color: "#b4541f" }}>{error}</Text>
          </View>
        ) : null}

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
              onSave={() => handleSavePlan(false)}
              onShare={() => handleSavePlan(true)}
              saving={saving}
              saved={!!savedPlan}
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

        {/* Play's GenAI policy: an in-app way to report the generated itinerary.
            One control for the whole plan — the model wrote it as one thing. */}
        <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
          <ReportAiButton
            surface="plan"
            content={[
              selectedPlan.plan_title,
              selectedPlan.tagline,
              ...selectedPlan.itinerary.map(
                (stop) => `${stop.time} · ${stop.activity} @ ${stop.location}`,
              ),
              selectedPlan.pro_tip,
            ]
              .filter(Boolean)
              .join("\n")}
          />
        </View>

        <Pressable onPress={() => router.push("/profile")} style={{ alignItems: "center", paddingVertical: 4, marginTop: 30 }}>
          <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary }}>
            Open My Plans
          </Text>
        </Pressable>
        </DesktopContainer>
      </ScrollView>

      <CreditsModal
        visible={showCreditsModal}
        onDismiss={() => setShowCreditsModal(false)}
      />
      {signInPromptEl}
    </View>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { ArrowUp, RotateCcw, Sparkles } from "lucide-react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import {
  runConciergeChat,
  type ConciergeOption,
  type ConciergeStopItem,
  type ConciergeTurn,
  type ConciergeUnderstanding,
} from "@/lib/concierge";
import { generateAIPlans, type AIPlan } from "@/lib/ai-planner";
import { trackEvent } from "@/lib/analytics";
import { successHaptic, tapHaptic } from "@/lib/haptics";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { ReportAiButton } from "@/components/ReportAiButton";
import { SoftCard, DesktopContainer } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW, SOFT_SHADOW_SM, DESKTOP_BREAKPOINT } from "@/lib/design";
import { useAuth } from "@/context/AuthContext";
import { useCredits } from "@/context/CreditsContext";
import { CreditsModal } from "@/components/CreditsModal";
import { SignInPrompt } from "@/components/SignInPrompt";
import { CONCIERGE_MAX_MESSAGES } from "@/lib/credits";
import { supabase } from "@/lib/supabase";
import { useLocalSearchParams } from "expo-router";

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
  /** Tap-action chips (e.g. "drill into plan"). Shown in UI but excluded from AI history. */
  isAction?: boolean;
  /** Synthetic in-character credits notice (out of credits / message cap) — never sent to the AI. */
  isCreditsNotice?: boolean;
  understanding?: ConciergeUnderstanding;
  quickReplies?: string[];
  options?: ConciergeOption[];
  followUp?: string[];
  plans?: AIPlan[];
  /** Plans on this message are the deterministic draft; the AI copy pass is
   *  still running and will swap them in place. */
  polishing?: boolean;
};

type Pending = "chat" | "plan" | null;

function createWelcomeMessage(): ChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    text: "Hey, I'm Tari — your We Outside concierge. I'll help you put together the perfect outing, but first I want to get it right. So… what's the occasion, and who's it for?",
    quickReplies: ["Date night", "Friends hangout", "Plan a big night out", "Surprise someone", "Just exploring"],
  };
}

const MAX_HISTORY = 12;

// The bottom tab bar floats (position:absolute, rounded, with a bottom margin)
// over screen content, so the composer must be lifted clear of it when the
// keyboard is closed. Mirrors the tab bar height + margin in app/(tabs)/_layout.
const TAB_BAR_CLEARANCE = 68 + (Platform.OS === "ios" ? 24 : 16) + 14;

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Turn the concierge's running understanding into compact recap chips. */
function buildUnderstandingChips(u?: ConciergeUnderstanding): string[] {
  if (!u) return [];
  const chips: string[] = [];
  if (u.occasion) chips.push(capitalize(u.occasion));
  if (u.relationship) chips.push(capitalize(u.relationship));
  if (u.people != null) chips.push(u.people === 1 ? "Solo" : `${u.people} people`);
  if (u.budget != null) chips.push(`$${u.budget}pp`);
  if (u.location) chips.push(u.location);
  if (u.timing) chips.push(capitalize(u.timing));
  if (u.vibe) chips.push(capitalize(u.vibe));
  if (u.cuisine) chips.push(capitalize(u.cuisine));
  if (u.dietary) chips.push(capitalize(u.dietary));
  if (u.drinks) chips.push(capitalize(u.drinks));
  if (u.stop_types) chips.push(capitalize(u.stop_types));
  return chips.slice(0, 8);
}

export default function ConciergeScreen() {
  const { colors } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && screenWidth >= DESKTOP_BREAKPOINT;
  const scrollRef = useRef<ScrollView>(null);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<Pending>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([createWelcomeMessage()]);
  const { canUseAI, refresh } = useCredits();
  const params = useLocalSearchParams<{ seed?: string }>();
  const seededRef = useRef<string | null>(null);
  // One credit funds one conversation; track whether THIS conversation's
  // credit has already been spent.
  const [conversationPaid, setConversationPaid] = useState(false);
  const [showCreditsModal, setShowCreditsModal] = useState(false);
  const { session } = useAuth();
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);

  const busy = pending !== null;
  const canSend = input.trim().length > 0 && !busy;

  useEffect(() => {
    trackEvent("concierge_opened").catch(() => {});
  }, []);

  // When the keyboard is up it covers the floating tab bar, so we collapse the
  // extra bottom lift; when it's down we restore the clearance.
  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const lastAssistantId = [...messages]
    .reverse()
    .find((message) => message.role === "assistant")?.id;

  function buildHistory(extra: ChatMessage[]): ConciergeTurn[] {
    return [...messages, ...extra]
      .filter((message) => !message.isAction && !message.isCreditsNotice)
      .map((message) => {
        let content = message.text;
        // Fold the structured options/plan back into the assistant's turn text
        // so the model can SEE what it already offered — otherwise "show me
        // another route" has nothing to vary from and it restarts gathering.
        if (message.options?.length) {
          const shown = message.options
            .map((o) => {
              const venues =
                o.venues?.length
                  ? o.venues
                  : (o.stop_breakdown ?? []).map((s) => s.venue);
              return `${o.title} [${venues.join(", ")}] $${o.budget}`;
            })
            .join("; ");
          content += `\n(Options already shown: ${shown})`;
        }
        if (message.plans?.length) {
          content += `\n(Detailed itinerary already shown for: ${message.plans
            .map((p) => p.plan_title)
            .join(", ")})`;
        }
        return { role: message.role, content };
      })
      .filter((turn) => turn.content.trim().length > 0)
      .slice(-MAX_HISTORY);
  }

  function handleReset() {
    if (busy) return;
    tapHaptic().catch(() => {});
    trackEvent("concierge_reset").catch(() => {});
    setMessages([createWelcomeMessage()]);
    setInput("");
    setConversationPaid(false);
    setShowCreditsModal(false);
  }

  async function handleSend(
    nextPrompt?: string,
    origin: "typed" | "quick_reply" | "follow_up" = "typed",
  ) {
    const prompt = (nextPrompt ?? input).trim();
    if (!prompt || busy) return;

    // Guests can read the chat UI; talking to Tari is members-only. Runs
    // before the credits gate and also catches ?seed= auto-sends and chips.
    if (!session) {
      setShowSignInPrompt(true);
      return;
    }

    // One credit funds one conversation; once spent, the chat keeps going
    // (up to the message cap) even if the balance later hits zero.
    // ── Credits gate ─────────────────────────────────────────────────────────
    // Out of daily/weekly credits and starting a NEW conversation → Tari
    // replies in-character. Zero LLM cost: we never call the edge function.
    if (!conversationPaid && !canUseAI()) {
      tapHaptic().catch(() => {});
      setInput("");
      setMessages((current) => [
        ...current,
        { id: `user-${Date.now()}`, role: "user", text: prompt },
        {
          id: `credits-${Date.now()}`,
          role: "assistant",
          text: "I'd love to dig into that, but you've used up today's free credits. I'm back at midnight with a fresh batch — save the thought for me!",
          isCreditsNotice: true,
        },
      ]);
      trackEvent("concierge_out_of_credits", {
        surface: "concierge_tab",
      }).catch(() => {});
      setShowCreditsModal(true);
      return;
    }

    // Conversations are capped at ~20 messages on a single credit.
    const userTurns = messages.filter(
      (m) => m.role === "user" && !m.isAction,
    ).length;
    if (conversationPaid && userTurns >= CONCIERGE_MAX_MESSAGES) {
      tapHaptic().catch(() => {});
      setInput("");
      setMessages((current) => [
        ...current,
        {
          id: `cap-${Date.now()}`,
          role: "assistant",
          text: "We've had a great run this conversation! Hit reset to start a fresh one — it just uses 1 more credit.",
          isCreditsNotice: true,
        },
      ]);
      return;
    }

    tapHaptic().catch(() => {});
    trackEvent("concierge_prompt_sent", { origin, prompt_length: prompt.length }).catch(() => {});
    setPending("chat");
    setInput("");

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: prompt,
    };
    const history = buildHistory([userMessage]);
    setMessages((current) => [...current, userMessage]);

    // Spend 1 credit to start a new conversation (once per conversation).
    if (!conversationPaid) {
      setConversationPaid(true);
      void (async () => {
        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            await supabase.rpc("increment_ai_plan_usage", {
              p_user_id: user.id,
              p_source: "free_quota",
            });
            await refresh();
          }
        } catch {
          /* non-fatal — credit accounting is best-effort */
        }
      })();
    }

    // Pass the latest accumulated understanding back to the AI so it retains
    // context between turns — the reply text alone is too sparse to re-derive.
    const currentUnderstanding = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.understanding)?.understanding;

    try {
      const response = await runConciergeChat(history, currentUnderstanding);
      trackEvent("concierge_response_received", {
        origin,
        phase: response.phase,
        option_count: response.options.length,
        follow_up_count: response.follow_up.length,
        quick_reply_count: response.quick_replies.length,
        source: response.source,
      }).catch(() => {});
      successHaptic().catch(() => {});
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: response.reply,
          understanding: response.understanding,
          quickReplies: response.phase === "gathering" ? response.quick_replies : [],
          options: response.options,
          followUp: response.phase === "ready" ? response.follow_up : [],
        },
      ]);
    } catch (error: any) {
      trackEvent("concierge_response_failed", {
        origin,
        prompt_length: prompt.length,
        message: error?.message ?? "unknown",
      }).catch(() => {});
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: "I lost my train of thought there — mind sending that again? If it keeps happening you can also use the manual planner.",
        },
      ]);
    } finally {
      setPending(null);
    }
  }

  async function handleDrillOption(option: ConciergeOption) {
    if (busy) return;
    if (!session) {
      setShowSignInPrompt(true);
      return;
    }

    tapHaptic().catch(() => {});
    trackEvent("concierge_option_selected", {
      title: option.title,
      budget: option.budget,
      vibe: option.vibe,
      location: option.location,
      people: option.people,
      stops: option.stops,
    }).catch(() => {});

    setPending("plan");
    // isAction = true so this chip is shown in the UI but never sent to Tari as
    // a user turn — keeps the AI's conversation history clean.
    setMessages((current) => [
      ...current,
      {
        id: `user-${Date.now()}`,
        role: "user",
        text: `Let's break down "${option.title}".`,
        isAction: true,
      },
    ]);

    // Carry what Tari learned (dietary needs, occasion, extra notes) into the
    // meal composer so combos respect it — e.g. a vegetarian partner.
    const understanding = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.understanding)?.understanding;

    // Map Tari's timing onto a meal type so the breakdown never composes a
    // tea/coffee order for an evening route. Evening is the default — most
    // concierge plans are nights out.
    const timing = (understanding?.timing ?? "").toLowerCase();
    const mealType = /breakfast|brunch|morning/.test(timing)
      ? "breakfast"
      : /lunch|midday|noon|afternoon/.test(timing)
        ? "lunch"
        : "dinner";

    // Tari's option budget is PER-PERSON (its venue metadata is ~$/person);
    // the planner's budget is the PARTY TOTAL. Convert at this boundary —
    // passing the per-head number through was how a $40-for-5 night became a
    // "$8 total" plan that could only go over budget.
    const people = Math.max(1, option.people);
    const totalBudget = Math.max(1, option.budget) * people;

    // Stable id so the draft message can be found and upgraded in place when the
    // AI copy pass lands. Two drill-downs can overlap; keying by id means each
    // one only ever rewrites its own message.
    const planMessageId = `assistant-${Date.now()}`;
    const introText = `${option.title} — ${option.people} ${option.people === 1 ? "person" : "people"}, $${totalBudget} total (~$${option.budget}/head), ${option.stops} ${option.stops === 1 ? "stop" : "stops"} around ${option.location}. Here's how it plays out:`;
    let drafted = false;

    try {
      const generated = await generateAIPlans(
        totalBudget,
        option.vibe,
        option.location,
        option.transport,
        option.people,
        option.stops,
        option.cuisine,
        // Activity tags + designated venues from Tari's (DB-corrected)
        // stop_breakdown, so "dinner → bowling" keeps its bowling stop.
        option.activityTags?.join(","),
        undefined,
        option.venues,
        {
          occasion: understanding?.occasion ?? null,
          dietary: understanding?.dietary ?? null,
          notes: understanding?.notes ?? null,
          drinks: understanding?.drinks ?? null,
          mealType,
          activityVenueNames: option.activityVenues,
        },
        // Draft: the route, its venues and the budget fit are already final.
        // Post the breakdown now instead of holding the chat for the ~35-55s
        // copy pass, and drop the skeleton so the composer unlocks.
        ({ plans: draftPlans }) => {
          drafted = true;
          successHaptic().catch(() => {});
          setPending(null);
          setMessages((current) => [
            ...current,
            {
              id: planMessageId,
              role: "assistant",
              text: introText,
              plans: draftPlans.slice(0, 1),
              polishing: true,
              followUp: ["Show me another route", "Make it cheaper", "Somewhere more romantic"],
            },
          ]);
        },
      );
      const topPlan = generated.slice(0, 1);
      if (drafted) {
        // Swap the polished copy into the message already on screen.
        setMessages((current) =>
          current.map((m) =>
            m.id === planMessageId ? { ...m, plans: topPlan, polishing: false } : m,
          ),
        );
      } else {
        // Offline fallback never drafts — it's instant, so post it here.
        successHaptic().catch(() => {});
        setMessages((current) => [
          ...current,
          {
            id: planMessageId,
            role: "assistant",
            text: introText,
            plans: topPlan,
            followUp: ["Show me another route", "Make it cheaper", "Somewhere more romantic"],
          },
        ]);
      }
    } catch (error: any) {
      const msg = String(error?.message ?? "");
      trackEvent("concierge_plan_gen_failed", { message: msg || "unknown" }).catch(() => {});
      // Everything after the draft is caught internally, so this is unreachable
      // today — but a stuck "still writing" line would outlive the failure, and
      // the draft on screen is a complete, valid plan. Settle it and say nothing.
      if (drafted) {
        setMessages((current) =>
          current.map((m) => (m.id === planMessageId ? { ...m, polishing: false } : m)),
        );
        return;
      }
      // Tell the user WHAT went wrong — a generic "snag" hides out-of-credits
      // and connectivity behind the same shrug.
      let text =
        "I hit a snag pulling the exact meals for that route. Want to try another one?";
      if (msg.includes("out of AI credits")) {
        text =
          "You've used all 5 of today's free AI credits, so I can't pull the meal breakdown right now. Your credits refill at midnight — the route above still stands.";
      } else if (msg === "CONNECTIVITY_NO_INTERNET") {
        text =
          "You look offline — I couldn't reach the kitchen. Check your connection and tap the route again.";
      } else if (msg === "CONNECTIVITY_POOR") {
        text =
          "Your connection is too slow to pull menus right now. Give it a moment and tap the route again.";
      }
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text,
        },
      ]);
    } finally {
      setPending(null);
    }
  }

  // Auto-send a request seeded from the itinerary "refine" box (peak intent).
  useEffect(() => {
    const seed = Array.isArray(params.seed) ? params.seed[0] : params.seed;
    if (seed && seededRef.current !== seed) {
      seededRef.current = seed;
      handleSend(seed, "typed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.seed]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <DesktopContainer maxWidth={720} style={{ flex: 1 }}>
      {/* Header */}
      <View style={{ paddingTop: 56, paddingHorizontal: 20, paddingBottom: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <Sparkles size={16} color={colors.accent} strokeWidth={1.8} />
              <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "700", color: colors.accent, letterSpacing: 1.2, textTransform: "uppercase" }}>
                AI Concierge · Tari
              </Text>
            </View>
            <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary, letterSpacing: -0.4 }}>
              Talk your way in
            </Text>
            <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 19 }}>
              Chat it through — I'll understand first, then plan around you.
            </Text>
          </View>

          {messages.length > 1 ? (
            <Pressable
              onPress={handleReset}
              hitSlop={10}
              disabled={busy}
              style={{
                width: 40,
                height: 40,
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                alignItems: "center",
                justifyContent: "center",
                opacity: busy ? 0.5 : 1,
              }}
            >
              <RotateCcw size={16} color={colors.textSecondary} strokeWidth={1.8} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, paddingTop: 8 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.map((message, index) => {
          const assistant = message.role === "assistant";
          const isLastAssistant = assistant && message.id === lastAssistantId;
          const understandingChips = isLastAssistant
            ? buildUnderstandingChips(message.understanding)
            : [];
          const showQuickReplies =
            isLastAssistant && !busy && (message.quickReplies?.length ?? 0) > 0;
          const showFollowUp =
            isLastAssistant && !busy && (message.followUp?.length ?? 0) > 0;

          return (
            <Animated.View
              key={message.id}
              entering={FadeInDown.delay(Math.min(index, 6) * 40).springify()}
              style={{ alignItems: assistant ? "flex-start" : "flex-end", marginBottom: 14 }}
            >
              {/* Action chip — tap trigger (e.g. drill into plan). Not a typed message. */}
              {message.isAction ? (
                <View
                  style={{
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: `${colors.accent}50`,
                    backgroundColor: `${colors.accent}12`,
                    paddingHorizontal: 14,
                    paddingVertical: 7,
                    maxWidth: "82%",
                  }}
                >
                  <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.accent }}>
                    {message.text}
                  </Text>
                </View>
              ) : (
              /* Bubble */
              <View
                style={{
                  maxWidth: "88%",
                  backgroundColor: assistant ? colors.surface : colors.accent,
                  borderRadius: RADIUS.xl,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  ...(assistant ? SOFT_SHADOW_SM : {}),
                }}
              >
                <Text
                  style={{
                    fontFamily: sans,
                    fontSize: 13,
                    lineHeight: 19,
                    color: assistant ? colors.textPrimary : "#FFFFFF",
                  }}
                >
                  {message.text}
                </Text>
              </View>
              )}

              {/* Play's GenAI policy: every surface showing model output needs an
                  in-app way to report it. Skip the seeded greeting (index 0). */}
              {assistant && !message.isAction && index > 0 ? (
                <ReportAiButton surface="concierge" content={message.text} />
              ) : null}

              {/* "What I've got so far" recap — only on the latest gathering turn */}
              {understandingChips.length > 0 ? (
                <Animated.View entering={FadeIn} style={{ width: "100%", marginTop: 10 }}>
                  <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 7 }}>
                    What I've got so far
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {understandingChips.map((chip) => (
                      <View
                        key={chip}
                        style={{
                          borderRadius: RADIUS.pill,
                          backgroundColor: `${colors.accent}14`,
                          borderWidth: 1,
                          borderColor: `${colors.accent}26`,
                          paddingHorizontal: 11,
                          paddingVertical: 5,
                        }}
                      >
                        <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: "600", color: colors.accent }}>
                          {chip}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Animated.View>
              ) : null}

              {/* Quick-reply chips (gathering phase) */}
              {showQuickReplies ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12, width: "100%" }}>
                  {message.quickReplies!.map((reply) => (
                    <Pressable
                      key={`${message.id}-${reply}`}
                      onPress={() => handleSend(reply, "quick_reply")}
                      style={{
                        borderRadius: RADIUS.pill,
                        borderWidth: 1,
                        borderColor: colors.accent,
                        backgroundColor: colors.surface,
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        ...SOFT_SHADOW_SM,
                      }}
                    >
                      <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "600", color: colors.accent }}>
                        {reply}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {/* Option cards (ready phase) */}
              {message.options?.length ? (
                <View style={{ width: "100%", marginTop: 12, gap: 12 }}>
                  {message.options.map((option) => (
                    <SoftCard
                      key={`${message.id}-${option.title}`}
                      onPress={() => handleDrillOption(option)}
                      contentStyle={{ padding: 16 }}
                    >
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: colors.textPrimary }}>
                            {option.title}
                          </Text>
                          <Text style={{ fontFamily: sans, fontSize: 12.5, color: colors.textSecondary, lineHeight: 18, marginTop: 5 }}>
                            {option.summary}
                          </Text>
                        </View>
                        <View
                          style={{
                            borderRadius: RADIUS.soft,
                            backgroundColor: colors.accent,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            minWidth: 62,
                            alignItems: "center",
                          }}
                        >
                          <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                            ${option.budget}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
                        {[
                          option.vibe,
                          option.location ? `📍 ${option.location}` : null,
                          `${option.people}p · ${option.stops} stops`,
                          option.cuisine || null,
                        ]
                          .filter(Boolean)
                          .map((tag) => (
                            <View
                              key={String(tag)}
                              style={{
                                borderRadius: RADIUS.pill,
                                backgroundColor: `${colors.accent}14`,
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                              }}
                            >
                              <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                                {tag}
                              </Text>
                            </View>
                          ))}
                      </View>

                      {/* Venue stop list — the actual restaurants/places */}
                      {((option.stop_breakdown?.length ?? 0) > 0 || (option.venues?.length ?? 0) > 0) ? (
                        <View style={{ marginTop: 10, gap: 5 }}>
                          {(option.stop_breakdown
                            ? option.stop_breakdown
                            : (option.venues ?? []).map((v): ConciergeStopItem => ({ type: "food", venue: v }))
                          ).map((stop, i) => (
                            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                              <View
                                style={{
                                  width: 20,
                                  height: 20,
                                  borderRadius: RADIUS.pill,
                                  backgroundColor: stop.type === "activity"
                                    ? `${colors.accent}22`
                                    : `${colors.accent}14`,
                                  alignItems: "center",
                                  justifyContent: "center",
                                }}
                              >
                                <Text style={{ fontSize: 10 }}>
                                  {stop.type === "activity" ? "🎭" : "🍽"}
                                </Text>
                              </View>
                              <Text
                                style={{ fontFamily: sans, fontSize: 12.5, color: colors.textPrimary, flex: 1 }}
                                numberOfLines={1}
                              >
                                {stop.venue}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      <Text style={{ fontFamily: sans, fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginTop: 10 }}>
                        {option.reason}
                      </Text>

                      <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
                        <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: colors.accent }}>
                          Get meal options →
                        </Text>
                      </View>
                    </SoftCard>
                  ))}
                </View>
              ) : null}

              {/* Itinerary plans */}
              {message.plans?.length ? (
                <View style={{ width: "100%", marginTop: 12, gap: 12 }}>
                  {message.polishing ? (
                    <Text style={{ fontFamily: sans, fontSize: 11.5, color: colors.textSecondary, opacity: 0.75 }}>
                      Venues are locked in — still writing the meals
                    </Text>
                  ) : null}
                  {message.plans.map((plan, idx) => (
                    <SoftCard key={`${message.id}-plan-${idx}`} contentStyle={{ padding: 16 }}>
                      <Text style={{ fontFamily: serif, fontSize: 16, fontWeight: "600", color: colors.textPrimary }}>
                        {plan.plan_title}
                      </Text>
                      <Text style={{ fontFamily: sans, fontSize: 12, fontStyle: "italic", color: colors.textSecondary, marginTop: 3, marginBottom: 14 }}>
                        {plan.tagline}
                      </Text>

                      {plan.itinerary.map((stop, sIdx) => (
                        <View
                          key={`stop-${sIdx}`}
                          style={{
                            borderTopWidth: sIdx > 0 ? 1 : 0,
                            borderTopColor: colors.border,
                            paddingTop: sIdx > 0 ? 12 : 0,
                            marginTop: sIdx > 0 ? 12 : 0,
                          }}
                        >
                          <Text style={{ fontFamily: sans, fontSize: 12.5, fontWeight: "700", color: colors.textPrimary }}>
                            {stop.time} · {stop.location}
                          </Text>
                          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 3, lineHeight: 17 }}>
                            {stop.activity}
                          </Text>

                          <View style={{ marginTop: 8, gap: 8 }}>
                            {stop.meal_options.map((meal, mIdx) => {
                              const overBy =
                                stop.stop_budget != null
                                  ? Math.ceil(meal.combo_total - stop.stop_budget)
                                  : 0;
                              return (
                              <View
                                key={`meal-${mIdx}`}
                                style={{
                                  borderRadius: RADIUS.soft,
                                  backgroundColor: `${colors.accent}0a`,
                                  padding: 10,
                                }}
                              >
                                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 5 }}>
                                  <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: colors.textPrimary, flex: 1 }}>
                                    {meal.combo_name}
                                  </Text>
                                  {overBy > 0 ? (
                                    <Text style={{ fontFamily: sans, fontSize: 10, fontWeight: "700", color: colors.accent }}>
                                      +${overBy} over
                                    </Text>
                                  ) : null}
                                  <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "700", color: colors.accent }}>
                                    ${meal.combo_total.toFixed(0)}
                                  </Text>
                                </View>
                                {meal.items.map((item, iIdx) => {
                                  const qty = item.qty ?? 1;
                                  return (
                                  <View key={`item-${iIdx}`} style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}>
                                    <Text style={{ fontFamily: sans, fontSize: 11, color: item.is_extra ? colors.accent : colors.textSecondary, flex: 1 }} numberOfLines={1}>
                                      {item.is_extra ? "+ " : "· "}{qty > 1 ? `${qty}× ` : ""}{item.dish}
                                    </Text>
                                    <Text style={{ fontFamily: sans, fontSize: 11, color: item.is_extra ? colors.accent : colors.textSecondary }}>
                                      ${(item.price * qty).toFixed(0)}
                                    </Text>
                                  </View>
                                  );
                                })}
                              </View>
                              );
                            })}
                          </View>
                        </View>
                      ))}
                    </SoftCard>
                  ))}
                </View>
              ) : null}

              {/* Follow-up chips (ready phase) */}
              {showFollowUp ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, width: "100%" }}>
                  {message.followUp!.map((followPrompt) => (
                    <Pressable
                      key={`${message.id}-${followPrompt}`}
                      onPress={() => handleSend(followPrompt, "follow_up")}
                      style={{
                        borderRadius: RADIUS.pill,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                      }}
                    >
                      <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textPrimary }}>
                        {followPrompt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </Animated.View>
          );
        })}

        {/* Typing indicator while the concierge is thinking */}
        {pending === "chat" ? (
          <Animated.View entering={FadeIn} style={{ alignItems: "flex-start", marginBottom: 14 }}>
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: RADIUS.xl,
                paddingHorizontal: 16,
                paddingVertical: 14,
                ...SOFT_SHADOW_SM,
              }}
            >
              <TypingDots color={colors.textSecondary} />
            </View>
          </Animated.View>
        ) : null}

        {/* Plan-generation skeleton */}
        {pending === "plan" ? (
          <View style={{ marginTop: 10, gap: 10 }}>
            <ShimmerSkeleton height={52} radius={RADIUS.xl} width="70%" />
            <ShimmerSkeleton height={140} radius={RADIUS.xl} />
          </View>
        ) : null}
      </ScrollView>

      {/* Composer — a floating pill lifted clear of the absolute tab bar */}
      <View
        style={{
          backgroundColor: colors.background,
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: keyboardOpen ? 12 : TAB_BAR_CLEARANCE,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: 8,
            backgroundColor: colors.surface,
            borderRadius: RADIUS.xxl,
            borderWidth: 1,
            borderColor: colors.border,
            paddingLeft: 18,
            paddingRight: 7,
            paddingVertical: 7,
            ...SOFT_SHADOW,
          }}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Tell Tari what you're planning…"
            placeholderTextColor={colors.textSecondary}
            multiline
            style={{
              flex: 1,
              maxHeight: 120,
              color: colors.textPrimary,
              fontFamily: sans,
              fontSize: 14,
              lineHeight: 20,
              paddingTop: Platform.OS === "ios" ? 9 : 6,
              paddingBottom: Platform.OS === "ios" ? 9 : 6,
              textAlignVertical: "center",
              borderWidth: 0,
              outlineStyle: "none",
            } as any}
          />
          <Pressable
            onPress={() => handleSend(undefined, "typed")}
            disabled={!canSend}
            hitSlop={6}
            style={{
              width: 42,
              height: 42,
              borderRadius: RADIUS.pill,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: canSend ? colors.accent : colors.border,
              ...(canSend ? { ...SOFT_SHADOW_SM, shadowColor: colors.accent, shadowOpacity: 0.45 } : {}),
            }}
          >
            {pending === "chat" ? (
              <ActivityIndicator size="small" color={colors.textSecondary} />
            ) : (
              <ArrowUp
                size={20}
                color={canSend ? "#FFFFFF" : colors.textSecondary}
                strokeWidth={2.4}
              />
            )}
          </Pressable>
        </View>
      </View>

      <CreditsModal
        visible={showCreditsModal}
        onDismiss={() => setShowCreditsModal(false)}
      />
      <SignInPrompt
        visible={showSignInPrompt}
        onDismiss={() => setShowSignInPrompt(false)}
      />
      </DesktopContainer>
    </KeyboardAvoidingView>
  );
}

/** Three pulsing dots — the "concierge is typing" indicator. */
function TypingDots({ color }: { color: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {[0, 1, 2].map((i) => (
        <TypingDot key={i} delay={i * 160} color={color} />
      ))}
    </View>
  );
}

function TypingDot({ delay, color }: { delay: number; color: string }) {
  const progress = useSharedValue(0.35);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: 460 }), -1, true),
    );
  }, [delay, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.7 + progress.value * 0.4 }],
  }));

  return (
    <Animated.View
      style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }, style]}
    />
  );
}

import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, MapPin, Send, Sparkles } from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useTheme } from "@/context/ThemeContext";
import {
  buildPlanParamsFromConciergeOption,
  runConciergeChat,
  type ConciergeOption,
} from "@/lib/concierge";
import { generateAIPlans, type AIPlan } from "@/lib/ai-planner";
import { trackEvent } from "@/lib/analytics";
import { successHaptic, tapHaptic } from "@/lib/haptics";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { OffsetShadowCard } from "@/components/ui";
import { mono, TRACK, DEPTH } from "@/lib/design";

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
  options?: ConciergeOption[];
  followUp?: string[];
  plans?: AIPlan[];
};

const QUICK_PROMPTS = [
  "I'm in Avondale, I have $40, and I want something spicy and vibey",
  "Plan a date night around Borrowdale with a $60 budget",
  "Give me a cheap crew plan for 4 near town",
];

export default function ConciergeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Tell me your area, budget, group size, or a mood. I’ll turn that into 2-3 routes you can drill into immediately.",
    },
  ]);

  useEffect(() => {
    trackEvent("concierge_opened").catch(() => {});
  }, []);

  async function handleSend(
    nextPrompt?: string,
    origin: "typed" | "quick_prompt" | "follow_up" = "typed",
  ) {
    const prompt = (nextPrompt ?? input).trim();
    if (!prompt || sending) return;

    tapHaptic().catch(() => {});
    trackEvent("concierge_prompt_sent", {
      origin,
      prompt_length: prompt.length,
    }).catch(() => {});
    setSending(true);
    setInput("");
    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, role: "user", text: prompt },
    ]);

    try {
      const response = await runConciergeChat(prompt);
      trackEvent("concierge_response_received", {
        origin,
        option_count: response.options.length,
        follow_up_count: response.follow_up.length,
        source: response.source,
      }).catch(() => {});
      successHaptic().catch(() => {});
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: response.reply,
          options: response.options,
          followUp: response.follow_up,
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
          text: "The concierge is unavailable right now. Try a shorter prompt or switch back to the manual planner.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleDrillOption(option: ConciergeOption) {
    if (sending) return;

    tapHaptic().catch(() => {});
    trackEvent("concierge_option_selected", {
      title: option.title,
      budget: option.budget,
      vibe: option.vibe,
      location: option.location,
      people: option.people,
      stops: option.stops,
    }).catch(() => {});

    setSending(true);
    setMessages((current) => [
      ...current,
      {
        id: `user-${Date.now()}`,
        role: "user",
        text: `Break down the ${option.title} route for me.`,
      },
    ]);

    try {
      const generated = await generateAIPlans(
        option.budget,
        option.vibe,
        option.location,
        option.transport,
        option.people,
        option.stops,
        option.cuisine
      );

      // Show only the best-fit plan — not 3 new unrelated itineraries
      const topPlan = generated.slice(0, 1);

      successHaptic().catch(() => {});
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: `${option.title} — ${option.people} ${option.people === 1 ? "person" : "people"}, $${option.budget} budget, ${option.stops} ${option.stops === 1 ? "stop" : "stops"} around ${option.location}. Here's how it plays out:`,
          plans: topPlan,
        },
      ]);
    } catch (error: any) {
      trackEvent("concierge_plan_gen_failed", {
        message: error?.message ?? "unknown",
      }).catch(() => {});
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: "I hit a snag pulling up the exact meals for that route. Can you try another one?",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={{
          paddingTop: 56,
          paddingHorizontal: 16,
          paddingBottom: 18,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          backgroundColor: colors.background,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable
            onPress={() => {
              tapHaptic().catch(() => {});
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/(tabs)");
              }
            }}
            style={{
              width: 42,
              height: 42,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.accent,
                letterSpacing: 3,
                textTransform: "uppercase",
              }}
            >
              // AI concierge
            </Text>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 22,
                fontWeight: "900",
                color: colors.textPrimary,
                textTransform: "uppercase",
                marginTop: 4,
                letterSpacing: TRACK.tight,
              }}
            >
              Talk Your Way In
            </Text>
          </View>
        </View>

        <View
          style={{
            marginTop: 16,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            backgroundColor: colors.surface,
            padding: 14,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Sparkles size={16} color={colors.textPrimary} />
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                fontWeight: "900",
                color: colors.textPrimary,
                letterSpacing: 2,
                textTransform: "uppercase",
              }}
            >
              Natural language route planner
            </Text>
          </View>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              lineHeight: 18,
              color: colors.textSecondary,
              marginTop: 8,
            }}
          >
            Ask like a person, not a form. Mention neighborhood, spend, group
            size, vibe, or dietary cue and I’ll frame a few routes for you.
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((message, index) => {
          const assistant = message.role === "assistant";

          return (
            <Animated.View
              key={message.id}
              entering={FadeInDown.delay(index * 40).springify()}
              style={{
                alignItems: assistant ? "flex-start" : "flex-end",
                marginBottom: 14,
              }}
            >
              <View
                style={{
                  width: "100%",
                  alignItems: assistant ? "flex-start" : "flex-end",
                }}
              >
                <View
                  style={{
                    maxWidth: "92%",
                    borderWidth: 1,
                    borderColor: assistant ? colors.textPrimary : colors.accent,
                    backgroundColor: assistant
                      ? colors.background
                      : colors.surface,
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      lineHeight: 18,
                      color: colors.textPrimary,
                    }}
                  >
                    {message.text}
                  </Text>
                </View>

                {message.options?.length ? (
                  <View style={{ width: "100%", marginTop: 12, gap: 14 }}>
                    {message.options.map((option) => (
                      <OffsetShadowCard
                        key={`${message.id}-${option.title}`}
                        depth={DEPTH.sm}
                        fill={colors.surface}
                        radius={6}
                        onPress={() => handleDrillOption(option)}
                        contentStyle={{ padding: 14 }}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: 12,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 13,
                                fontWeight: "900",
                                color: colors.textPrimary,
                                textTransform: "uppercase",
                              }}
                            >
                              {option.title}
                            </Text>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                color: colors.textSecondary,
                                lineHeight: 17,
                                marginTop: 6,
                              }}
                            >
                              {option.summary}
                            </Text>
                          </View>
                          <View
                            style={{
                              borderWidth: 1.5,
                              borderColor: colors.textPrimary,
                              borderRadius: 4,
                              backgroundColor: colors.accent,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              minWidth: 70,
                              alignItems: "center",
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 12,
                                fontWeight: "900",
                                color: colors.background,
                              }}
                            >
                              ${option.budget}
                            </Text>
                          </View>
                        </View>

                        <View
                          style={{
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: 8,
                            marginTop: 12,
                          }}
                        >
                          <View
                            style={{
                              borderWidth: 1,
                              borderColor: colors.border,
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 9,
                                color: colors.textPrimary,
                              }}
                            >
                              {option.vibe}
                            </Text>
                          </View>
                          <View
                            style={{
                              borderWidth: 1,
                              borderColor: colors.border,
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <MapPin size={11} color={colors.textPrimary} />
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 9,
                                color: colors.textPrimary,
                              }}
                            >
                              {option.location}
                            </Text>
                          </View>
                          <View
                            style={{
                              borderWidth: 1,
                              borderColor: colors.border,
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 9,
                                color: colors.textPrimary,
                              }}
                            >
                              {option.people}P / {option.stops} STOPS
                            </Text>
                          </View>
                          {option.cuisine ? (
                            <View
                              style={{
                                borderWidth: 1,
                                borderColor: colors.border,
                                paddingHorizontal: 9,
                                paddingVertical: 6,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: mono,
                                  fontSize: 9,
                                  color: colors.textPrimary,
                                }}
                              >
                                {option.cuisine}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            lineHeight: 17,
                            color: colors.textSecondary,
                            marginTop: 12,
                          }}
                        >
                          {option.reason}
                        </Text>

                        <View
                          style={{
                            marginTop: 12,
                            borderTopWidth: 1,
                            borderTopColor: colors.border,
                            paddingTop: 12,
                            alignItems: "flex-start",
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 10,
                              fontWeight: "900",
                              color: colors.accent,
                              letterSpacing: 2,
                              textTransform: "uppercase",
                            }}
                          >
                            Get Meal Options →
                          </Text>
                        </View>
                      </OffsetShadowCard>
                    ))}
                  </View>
                ) : null}

                {message.plans?.length ? (
                  <View style={{ width: "100%", marginTop: 12, gap: 14 }}>
                    {message.plans.map((plan, idx) => (
                      <View
                        key={`${message.id}-plan-${idx}`}
                        style={{
                          borderWidth: 1,
                          borderColor: colors.textPrimary,
                          backgroundColor: colors.surface,
                          padding: 14,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 13,
                            fontWeight: "900",
                            color: colors.textPrimary,
                            textTransform: "uppercase",
                          }}
                        >
                          {plan.plan_title}
                        </Text>
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            lineHeight: 16,
                            color: colors.textSecondary,
                            marginTop: 4,
                            marginBottom: 12,
                          }}
                        >
                          {plan.tagline}
                        </Text>
                        
                        {plan.itinerary.map((stop, sIdx) => (
                          <View
                            key={`stop-${sIdx}`}
                            style={{
                              borderTopWidth: 1,
                              borderTopColor: colors.border,
                              paddingTop: 12,
                              marginTop: sIdx > 0 ? 12 : 0,
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 11,
                                fontWeight: "900",
                                color: colors.textPrimary,
                              }}
                            >
                              {stop.time} · {stop.location}
                            </Text>
                            <Text
                              style={{
                                fontFamily: mono,
                                fontSize: 10,
                                lineHeight: 16,
                                color: colors.textSecondary,
                                marginTop: 4,
                              }}
                            >
                              {stop.activity}
                            </Text>
                            
                            <View style={{ marginTop: 8, gap: 10 }}>
                              {stop.meal_options.map((meal, mIdx) => (
                                <View
                                  key={`meal-${mIdx}`}
                                  style={{
                                    borderWidth: 1,
                                    borderColor: colors.border,
                                    padding: 10,
                                    backgroundColor: colors.background,
                                  }}
                                >
                                  <View
                                    style={{
                                      flexDirection: "row",
                                      justifyContent: "space-between",
                                      marginBottom: 6,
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
                                      {meal.combo_name.toUpperCase()}
                                    </Text>
                                    <Text
                                      style={{
                                        fontFamily: mono,
                                        fontSize: 10,
                                        fontWeight: "900",
                                        color: colors.textPrimary,
                                      }}
                                    >
                                      ${meal.combo_total.toFixed(0)}
                                    </Text>
                                  </View>
                                  {meal.items.map((item, iIdx) => (
                                    <View
                                      key={`item-${iIdx}`}
                                      style={{
                                        flexDirection: "row",
                                        justifyContent: "space-between",
                                        marginTop: 2,
                                      }}
                                    >
                                      <Text
                                        style={{
                                          fontFamily: mono,
                                          fontSize: 9,
                                          color: item.is_extra
                                            ? colors.textSecondary
                                            : colors.textPrimary,
                                          flex: 1,
                                        }}
                                        numberOfLines={1}
                                      >
                                        • {item.dish}
                                      </Text>
                                      <Text
                                        style={{
                                          fontFamily: mono,
                                          fontSize: 9,
                                          color: colors.textSecondary,
                                        }}
                                      >
                                        ${item.price.toFixed(0)}
                                      </Text>
                                    </View>
                                  ))}
                                </View>
                              ))}
                            </View>
                          </View>
                        ))}
                      </View>
                    ))}
                  </View>
                ) : null}

                {assistant && message.followUp?.length ? (
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 8,
                      marginTop: 10,
                      width: "100%",
                    }}
                  >
                    {message.followUp.map((followPrompt) => (
                      <Pressable
                        key={`${message.id}-${followPrompt}`}
                        onPress={() => handleSend(followPrompt, "follow_up")}
                        style={{
                          borderWidth: 1,
                          borderColor: colors.textPrimary,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            color: colors.textPrimary,
                          }}
                        >
                          {followPrompt}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            </Animated.View>
          );
        })}

        {messages.length === 1 ? (
          <View style={{ marginTop: 4 }}>
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: colors.textSecondary,
                letterSpacing: 2,
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              Quick starts
            </Text>
            <View style={{ gap: 10 }}>
              {QUICK_PROMPTS.map((prompt) => (
                <Pressable
                  key={prompt}
                  onPress={() => handleSend(prompt, "quick_prompt")}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: 14,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      lineHeight: 18,
                      color: colors.textPrimary,
                    }}
                  >
                    {prompt}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {sending ? (
          <View style={{ marginTop: 10, gap: 10 }}>
            <ShimmerSkeleton height={62} radius={14} width="74%" />
            <ShimmerSkeleton height={136} radius={16} />
            <ShimmerSkeleton height={136} radius={16} />
          </View>
        ) : null}
      </ScrollView>

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.background,
          padding: 16,
          gap: 12,
        }}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="I'm near Avondale, $35, 2 people, spicy but not too loud..."
          placeholderTextColor={colors.textSecondary}
          multiline
          style={{
            minHeight: 92,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            color: colors.textPrimary,
            paddingHorizontal: 14,
            paddingVertical: 12,
            fontFamily: mono,
            fontSize: 12,
            textAlignVertical: "top",
          }}
        />
        <Pressable
          onPress={() => handleSend(undefined, "typed")}
          disabled={sending || !input.trim()}
          style={{
            borderWidth: 1.5,
            borderColor: colors.textPrimary,
            borderRadius: 6,
            backgroundColor: input.trim() ? colors.textPrimary : colors.border,
            paddingVertical: 15,
            alignItems: "center",
            opacity: sending ? 0.75 : 1,
            shadowColor: colors.accent,
            shadowOffset: { width: DEPTH.sm, height: DEPTH.sm },
            shadowOpacity: input.trim() ? 1 : 0,
            shadowRadius: 0,
            elevation: input.trim() ? 5 : 0,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Send
              size={15}
              color={input.trim() ? colors.background : colors.textSecondary}
            />
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                fontWeight: "900",
                color: input.trim() ? colors.background : colors.textSecondary,
                letterSpacing: 2,
                textTransform: "uppercase",
              }}
            >
              {sending ? "Thinking..." : "Ask Concierge"}
            </Text>
          </View>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

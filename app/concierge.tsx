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
import { trackEvent } from "@/lib/analytics";
import { successHaptic, tapHaptic } from "@/lib/haptics";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
  options?: ConciergeOption[];
  followUp?: string[];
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
              router.back();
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
                color: colors.textSecondary,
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
                  <View style={{ width: "100%", marginTop: 12, gap: 10 }}>
                    {message.options.map((option) => (
                      <Pressable
                        key={`${message.id}-${option.title}`}
                        onPress={() => {
                          tapHaptic().catch(() => {});
                          trackEvent("concierge_option_selected", {
                            title: option.title,
                            budget: option.budget,
                            vibe: option.vibe,
                            location: option.location,
                            people: option.people,
                            stops: option.stops,
                          }).catch(() => {});
                          router.push({
                            pathname: "/plan",
                            params: buildPlanParamsFromConciergeOption(option),
                          });
                        }}
                        style={{
                          borderWidth: 1,
                          borderColor: colors.textPrimary,
                          backgroundColor: colors.surface,
                          padding: 14,
                        }}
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
                              borderWidth: 1,
                              borderColor: colors.textPrimary,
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
                                color: colors.textPrimary,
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
                              color: colors.textPrimary,
                              letterSpacing: 2,
                              textTransform: "uppercase",
                            }}
                          >
                            Drill Into This Route
                          </Text>
                        </View>
                      </Pressable>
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
            borderWidth: 1,
            borderColor: colors.textPrimary,
            backgroundColor: input.trim() ? colors.textPrimary : colors.border,
            paddingVertical: 14,
            alignItems: "center",
            opacity: sending ? 0.75 : 1,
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

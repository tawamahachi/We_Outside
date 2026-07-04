import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, Copy, RefreshCw, Share2 } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { ExtrudedText } from "@/components/ui";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import * as Clipboard from "expo-clipboard";
import {
  buildShareUrl,
  getSharedPlan,
  openShareSheet,
  setPlanCompleted,
  trackSharedPlan,
  type SavedPlanRecord,
} from "@/lib/plans";
import { tapHaptic } from "@/lib/haptics";

const mono = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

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

export default function SharedPlanScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [plan, setPlan] = useState<SavedPlanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function load() {
      if (!token) return;
      setLoading(true);
      setError("");
      try {
        const next = await getSharedPlan(token);
        if (mounted) setPlan(next);
      } catch (err: any) {
        if (mounted) setError(err?.message ?? "Failed to load shared plan.");
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, [token]);

  const shareUrl = useMemo(
    () => (plan ? buildShareUrl(`/shared-plan/${plan.share_token}`) : ""),
    [plan],
  );
  const isOwner = !!plan && user?.id === plan.user_id;

  async function handleShare() {
    if (!plan) return;
    tapHaptic().catch(() => {});
    await openShareSheet(plan.title, shareUrl);
    if (isOwner) {
      await trackSharedPlan(plan.id, plan.share_token).catch(() => {});
    }
  }

  async function handleCopy() {
    if (!shareUrl) return;
    tapHaptic().catch(() => {});
    await Clipboard.setStringAsync(shareUrl);
  }

  async function handleToggleComplete() {
    if (!plan || !isOwner) return;
    tapHaptic().catch(() => {});
    setUpdating(true);
    try {
      const next = await setPlanCompleted(plan, !plan.completed_at);
      setPlan(next);
    } catch (err: any) {
      setError(err?.message ?? "Failed to update completion.");
    } finally {
      setUpdating(false);
    }
  }

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          paddingHorizontal: 20,
          paddingTop: 72,
        }}
      >
        <Text
          style={{
            fontFamily: mono,
            fontSize: 18,
            fontWeight: "900",
            color: colors.textPrimary,
            letterSpacing: 3,
            textTransform: "uppercase",
          }}
        >
          Loading shared plan
        </Text>
        <View style={{ marginTop: 20, gap: 14 }}>
          <ShimmerSkeleton height={92} radius={16} />
          <ShimmerSkeleton height={160} radius={18} />
          <ShimmerSkeleton height={160} radius={18} />
        </View>
      </View>
    );
  }

  if (!plan) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.textPrimary,
            padding: 24,
            width: "100%",
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 18,
              fontWeight: "900",
              color: colors.textPrimary,
              textTransform: "uppercase",
            }}
          >
            LINK NOT FOUND
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: colors.textSecondary,
              marginTop: 10,
            }}
          >
            {error || "This shared plan is unavailable."}
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={{
              marginTop: 16,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              backgroundColor: colors.textPrimary,
              paddingVertical: 12,
              alignItems: "center",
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
              GO BACK
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: isOwner ? 180 : 120 }}
      >
        <View
          style={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 18 }}
        >
          <ExtrudedText
            fontSize={15}
            depth={3}
            letterSpacing={-1}
            color={colors.textPrimary}
            shadowColor={colors.accent}
            style={{ marginBottom: 16 }}
          >
            WE OUTSIDE
          </ExtrudedText>

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Pressable
              onPress={() => {
                tapHaptic().catch(() => {});
                router.back();
              }}
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                padding: 8,
              }}
            >
              <ArrowLeft size={18} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={handleCopy}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  padding: 8,
                }}
              >
                <Copy size={16} color={colors.textPrimary} />
              </Pressable>
              <Pressable
                onPress={handleShare}
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  padding: 8,
                  backgroundColor: colors.textPrimary,
                }}
              >
                <Share2 size={16} color={colors.background} />
              </Pressable>
            </View>
          </View>

          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.accent,
              marginTop: 18,
              letterSpacing: 3,
            }}
          >
            // SHARED ITINERARY
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 24,
              fontWeight: "900",
              color: colors.textPrimary,
              marginTop: 8,
              textTransform: "uppercase",
            }}
          >
            {plan.title}
          </Text>
          <Text
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: colors.textSecondary,
              marginTop: 8,
              lineHeight: 18,
            }}
          >
            {plan.plan_data.tagline}
          </Text>

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              marginTop: 16,
            }}
          >
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textPrimary,
                }}
              >
                ${plan.total_estimated_spend}
              </Text>
            </View>
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textPrimary,
                }}
              >
                {plan.people === 1 ? "SOLO" : `${plan.people} PEOPLE`}
              </Text>
            </View>
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textPrimary,
                }}
              >
                {plan.stops} STOP{plan.stops === 1 ? "" : "S"}
              </Text>
            </View>
            {plan.completed_at ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  backgroundColor: colors.textPrimary,
                }}
              >
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    color: colors.background,
                  }}
                >
                  COMPLETED
                </Text>
              </View>
            ) : null}
          </View>

          <Text
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: colors.textSecondary,
              marginTop: 14,
            }}
          >
            {shareUrl}
          </Text>
          {error ? (
            <Text
              style={{
                fontFamily: mono,
                fontSize: 10,
                color: "#f87171",
                marginTop: 10,
              }}
            >
              {error}
            </Text>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          {plan.plan_data.itinerary.map((stop, index) => (
            <View
              key={`${stop.location}-${index}`}
              style={{
                borderWidth: 1.5,
                borderColor: colors.textPrimary,
                borderRadius: 8,
                backgroundColor: colors.surface,
                padding: 16,
                shadowColor: colors.hardShadow,
                shadowOffset: { width: 6, height: 6 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 6,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  marginBottom: 8,
                }}
              >
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 10,
                      color: colors.accent,
                      letterSpacing: 2,
                    }}
                  >
                    STOP 0{index + 1}
                  </Text>
                  <Text
                    style={{
                      fontFamily: mono,
                      fontSize: 15,
                      fontWeight: "900",
                      color: colors.textPrimary,
                      marginTop: 4,
                      textTransform: "uppercase",
                    }}
                  >
                    {stop.location}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 13,
                    fontWeight: "900",
                    color: colors.textPrimary,
                  }}
                >
                  ${stop.estimated_cost_usd}
                </Text>
              </View>

              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  color: colors.textSecondary,
                }}
              >
                {stop.time}
              </Text>
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 11,
                  color: colors.textSecondary,
                  lineHeight: 18,
                  marginTop: 8,
                }}
              >
                {stop.activity}
              </Text>

              {stop.meal_options?.length ? (
                <View style={{ marginTop: 14, gap: 8 }}>
                  {stop.meal_options.map((combo, comboIndex) => (
                    <View
                      key={`${combo.combo_name}-${comboIndex}`}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.border,
                        padding: 12,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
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
                          {combo.combo_name}
                        </Text>
                        <Text
                          style={{
                            fontFamily: mono,
                            fontSize: 10,
                            fontWeight: "900",
                            color: colors.textPrimary,
                          }}
                        >
                          ${combo.combo_total}
                        </Text>
                      </View>
                      {combo.items.map((item, itemIndex) => (
                        <View
                          key={`${item.dish}-${itemIndex}`}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            paddingTop: 6,
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 10,
                              color: item.is_extra
                                ? "#f87171"
                                : colors.textSecondary,
                              flex: 1,
                            }}
                          >
                            {item.is_extra ? "+ " : "· "}
                            {item.dish}
                          </Text>
                          <Text
                            style={{
                              fontFamily: mono,
                              fontSize: 10,
                              color: item.is_extra
                                ? "#f87171"
                                : colors.textSecondary,
                            }}
                          >
                            ${item.price}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.textPrimary,
          padding: 16,
          gap: 8,
        }}
      >
        {isOwner ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={handleToggleComplete}
              disabled={updating}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor: plan.completed_at
                  ? colors.background
                  : colors.textPrimary,
                paddingVertical: 14,
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: mono,
                  fontSize: 10,
                  fontWeight: "900",
                  color: plan.completed_at
                    ? colors.textPrimary
                    : colors.background,
                  letterSpacing: 2,
                }}
              >
                {plan.completed_at ? "[ MARK ACTIVE ]" : "[ MARK COMPLETED ]"}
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
                paddingVertical: 14,
                alignItems: "center",
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <RefreshCw size={14} color={colors.textPrimary} />
                <Text
                  style={{
                    fontFamily: mono,
                    fontSize: 10,
                    fontWeight: "900",
                    color: colors.textPrimary,
                    letterSpacing: 2,
                  }}
                >
                  REGENERATE
                </Text>
              </View>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={handleShare}
          style={{
            borderWidth: 1.5,
            borderColor: colors.textPrimary,
            borderRadius: 6,
            backgroundColor: colors.textPrimary,
            paddingVertical: 16,
            alignItems: "center",
            shadowColor: colors.accent,
            shadowOffset: { width: 4, height: 4 },
            shadowOpacity: 1,
            shadowRadius: 0,
            elevation: 5,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Share2 size={16} color={colors.background} />
            <Text
              style={{
                fontFamily: mono,
                fontSize: 11,
                fontWeight: "900",
                color: colors.background,
                letterSpacing: 3,
              }}
            >
              SHARE THIS PLAN
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

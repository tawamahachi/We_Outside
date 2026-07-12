import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, CheckCircle2, Copy, RefreshCw, Share2 } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { SoftCard, DesktopContainer, RouteTimeline } from "@/components/ui";
import { ShimmerSkeleton } from "@/components/ShimmerSkeleton";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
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

const DANGER = "#D0534F";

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

function MetaPill({ label, active = false }: { label: string; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        borderRadius: RADIUS.pill,
        backgroundColor: active ? `${colors.primary}1A` : colors.surface,
        borderWidth: active ? 0 : 1,
        borderColor: colors.border,
        paddingHorizontal: 12,
        paddingVertical: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
      }}
    >
      {active && <CheckCircle2 size={11} color={colors.primary} />}
      <Text
        style={{
          fontFamily: sans,
          fontSize: 12,
          fontWeight: "600",
          color: active ? colors.primary : colors.textPrimary,
        }}
      >
        {label}
      </Text>
    </View>
  );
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

  // Old saved rows may predate meal_options — RouteTimeline expects an array.
  const timelineStops = useMemo(
    () =>
      (plan?.plan_data.itinerary ?? []).map((stop) => ({
        ...stop,
        meal_options: stop.meal_options ?? [],
      })),
    [plan],
  );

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
      <View style={{ flex: 1, backgroundColor: colors.background, paddingHorizontal: 20, paddingTop: 72 }}>
        <Text style={{ fontFamily: serif, fontSize: 22, fontWeight: "600", color: colors.textPrimary }}>
          Loading shared plan…
        </Text>
        <View style={{ marginTop: 20, gap: 14 }}>
          <ShimmerSkeleton height={92} radius={RADIUS.xl} />
          <ShimmerSkeleton height={160} radius={RADIUS.xl} />
          <ShimmerSkeleton height={160} radius={RADIUS.xl} />
        </View>
      </View>
    );
  }

  if (!plan) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <SoftCard contentStyle={{ padding: 24, width: "100%", maxWidth: 420 }}>
          <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: "600", color: colors.textPrimary }}>
            Link not found
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 8, lineHeight: 19 }}>
            {error || "This shared plan is unavailable."}
          </Text>
          <Pressable
            onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
            style={({ pressed }) => ({
              marginTop: 18,
              borderRadius: RADIUS.xl,
              backgroundColor: colors.accent,
              paddingVertical: 13,
              alignItems: "center",
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
              Go back
            </Text>
          </Pressable>
        </SoftCard>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: isOwner ? 190 : 130 }}
        showsVerticalScrollIndicator={false}
      >
        <DesktopContainer maxWidth={680}>
        <View style={{ paddingHorizontal: 20, paddingTop: 56, paddingBottom: 18 }}>
          <Text
            style={{
              fontFamily: sans,
              fontSize: 11,
              fontWeight: "700",
              color: colors.accent,
              letterSpacing: 1.5,
              textTransform: "uppercase",
              marginBottom: 16,
            }}
          >
            We Outside · Shared itinerary
          </Text>

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Pressable
              onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
              style={{
                width: 36,
                height: 36,
                borderRadius: RADIUS.soft,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.surface,
                ...SOFT_SHADOW_SM,
              }}
            >
              <ArrowLeft size={16} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={handleCopy}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.soft,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.surface,
                  ...SOFT_SHADOW_SM,
                }}
              >
                <Copy size={15} color={colors.textPrimary} />
              </Pressable>
              <Pressable
                onPress={handleShare}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.soft,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.accent,
                  ...SOFT_SHADOW_SM,
                  shadowColor: colors.accent,
                  shadowOpacity: 0.35,
                }}
              >
                <Share2 size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary, marginTop: 18 }}>
            {plan.title}
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 6, lineHeight: 19 }}>
            {plan.plan_data.tagline}
          </Text>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
            <MetaPill label={`$${plan.total_estimated_spend}`} />
            <MetaPill label={plan.people === 1 ? "Solo" : `${plan.people} people`} />
            <MetaPill label={`${plan.stops} stop${plan.stops === 1 ? "" : "s"}`} />
            {plan.completed_at ? <MetaPill label="Completed" active /> : null}
          </View>

          {error ? (
            <Text style={{ fontFamily: sans, fontSize: 12, color: DANGER, marginTop: 12 }}>
              {error}
            </Text>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          <RouteTimeline stops={timelineStops} />
        </View>
        </DesktopContainer>
      </ScrollView>

      {/* Bottom bar */}
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          padding: 16,
          gap: 8,
        }}
      >
        {isOwner ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={handleToggleComplete}
              disabled={updating}
              style={({ pressed }) => ({
                flex: 1,
                borderRadius: RADIUS.soft,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: plan.completed_at ? "transparent" : colors.surface,
                paddingVertical: 12,
                alignItems: "center",
                opacity: updating ? 0.6 : pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textPrimary }}>
                {plan.completed_at ? "Mark active" : "Mark completed"}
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
              style={({ pressed }) => ({
                flex: 1,
                borderRadius: RADIUS.soft,
                borderWidth: 1,
                borderColor: colors.border,
                paddingVertical: 12,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                gap: 6,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <RefreshCw size={12} color={colors.textPrimary} />
              <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: "600", color: colors.textPrimary }}>
                Regenerate
              </Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={handleShare}
          style={({ pressed }) => ({
            borderRadius: RADIUS.xl,
            backgroundColor: colors.accent,
            paddingVertical: 15,
            alignItems: "center",
            opacity: pressed ? 0.85 : 1,
            ...SOFT_SHADOW_SM,
            shadowColor: colors.accent,
            shadowOpacity: 0.35,
          })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Share2 size={15} color="#FFFFFF" />
            <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
              Share this plan
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

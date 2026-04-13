import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import { supabase } from "@/lib/supabase";
import type { TierKey, FeatureKey } from "@/lib/subscription-tiers";
import {
  TIERS,
  hasFeature as tierHasFeature,
  getFeatureLimit,
  isTierAtLeast,
} from "@/lib/subscription-tiers";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SubscriptionState {
  id: string | null;
  tier: TierKey;
  status: "active" | "trialing" | "past_due" | "cancelled" | "expired";
  billingCycle: "monthly" | "annual" | "none";
  paymentMethod: string | null;
  amountUsd: number;
  currentPeriodEnd: string | null;
  startedAt: string | null;
  creditBalance: number;
}

interface SubscriptionContextValue {
  /** Current subscription state */
  subscription: SubscriptionState;
  /** Whether the subscription data is still loading */
  loading: boolean;
  /** Check if user has a specific feature */
  hasFeature: (feature: FeatureKey) => boolean;
  /** Check if user can use AI planning (quota not exhausted) */
  canUseAI: () => boolean;
  /** Remaining AI plans for free tier users this month (-1 = unlimited) */
  remainingAIPlans: number;
  /** Whether user is on a trial */
  isTrialing: boolean;
  /** Whether user has at least the given tier */
  isAtLeast: (tier: TierKey) => boolean;
  /** Tier display info */
  tierName: string;
  tierBadge: string | null;
  /** Refresh subscription state from DB */
  refresh: () => Promise<void>;
  /** Navigate to upgrade screen */
  openUpgrade: () => void;
  /** Callback setter for upgrade navigation (set by layout) */
  setUpgradeHandler: (handler: () => void) => void;
}

const DEFAULT_SUBSCRIPTION: SubscriptionState = {
  id: null,
  tier: "explorer",
  status: "active",
  billingCycle: "none",
  paymentMethod: null,
  amountUsd: 0,
  currentPeriodEnd: null,
  startedAt: null,
  creditBalance: 0,
};

const SubscriptionContext = createContext<SubscriptionContextValue>({
  subscription: DEFAULT_SUBSCRIPTION,
  loading: true,
  hasFeature: () => false,
  canUseAI: () => true,
  remainingAIPlans: 2,
  isTrialing: false,
  isAtLeast: () => false,
  tierName: "Explorer",
  tierBadge: null,
  refresh: async () => {},
  openUpgrade: () => {},
  setUpgradeHandler: () => {},
});

export function useSubscription() {
  return useContext(SubscriptionContext);
}

// ─── AI Quota Tracking (local state) ─────────────────────────────────────────

interface AIQuotaState {
  allowed: boolean;
  tier: TierKey;
  used: number;
  limit: number;
  creditsRemaining: number;
  source: "subscription" | "free_quota" | "credit_pack" | "none";
}

// ─── Provider ────────────────────────────────────────────────────────────────

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [subscription, setSubscription] =
    useState<SubscriptionState>(DEFAULT_SUBSCRIPTION);
  const [loading, setLoading] = useState(true);
  const [aiQuota, setAiQuota] = useState<AIQuotaState | null>(null);
  const [upgradeHandler, setUpgradeHandlerState] = useState<(() => void) | null>(
    null,
  );

  const loadSubscription = useCallback(async () => {
    if (!user) {
      setSubscription(DEFAULT_SUBSCRIPTION);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc("get_user_subscription", {
        p_user_id: user.id,
      });

      if (error) {
        console.warn("[subscription] Failed to load:", error.message);
        setSubscription(DEFAULT_SUBSCRIPTION);
        setLoading(false);
        return;
      }

      const sub = data as Record<string, unknown> | null;
      if (!sub) {
        setSubscription(DEFAULT_SUBSCRIPTION);
        setLoading(false);
        return;
      }

      setSubscription({
        id: (sub.id as string) ?? null,
        tier: (sub.tier as TierKey) ?? "explorer",
        status:
          (sub.status as SubscriptionState["status"]) ?? "active",
        billingCycle:
          (sub.billing_cycle as SubscriptionState["billingCycle"]) ?? "none",
        paymentMethod: (sub.payment_method as string) ?? null,
        amountUsd: Number(sub.amount_usd ?? 0),
        currentPeriodEnd: (sub.current_period_end as string) ?? null,
        startedAt: (sub.started_at as string) ?? null,
        creditBalance: Number(sub.credit_balance ?? 0),
      });
    } catch (err) {
      console.warn("[subscription] Error:", err);
      setSubscription(DEFAULT_SUBSCRIPTION);
    } finally {
      setLoading(false);
    }
  }, [user]);

  const loadAIQuota = useCallback(async () => {
    if (!user) {
      setAiQuota(null);
      return;
    }

    try {
      const { data, error } = await supabase.rpc("check_ai_plan_quota", {
        p_user_id: user.id,
      });

      if (error || !data) {
        setAiQuota(null);
        return;
      }

      const q = data as Record<string, unknown>;
      setAiQuota({
        allowed: Boolean(q.allowed),
        tier: (q.tier as TierKey) ?? "explorer",
        used: Number(q.used ?? 0),
        limit: Number(q.limit ?? 2),
        creditsRemaining: Number(q.credits_remaining ?? 0),
        source: (q.source as AIQuotaState["source"]) ?? "none",
      });
    } catch {
      setAiQuota(null);
    }
  }, [user]);

  useEffect(() => {
    loadSubscription();
    loadAIQuota();
  }, [loadSubscription, loadAIQuota]);

  const refresh = useCallback(async () => {
    await Promise.all([loadSubscription(), loadAIQuota()]);
  }, [loadSubscription, loadAIQuota]);

  const hasFeatureCheck = useCallback(
    (feature: FeatureKey): boolean => {
      return tierHasFeature(subscription.tier, feature);
    },
    [subscription.tier],
  );

  const canUseAI = useCallback((): boolean => {
    // Unlimited tiers
    if (isTierAtLeast(subscription.tier, "vibe_pass")) return true;
    // Check quota
    if (aiQuota) return aiQuota.allowed;
    // Default: allow (quota not loaded yet)
    return true;
  }, [subscription.tier, aiQuota]);

  const remainingAIPlans =
    subscription.tier !== "explorer"
      ? -1
      : aiQuota
        ? Math.max(0, aiQuota.limit - aiQuota.used) + aiQuota.creditsRemaining
        : 2;

  const openUpgrade = useCallback(() => {
    if (upgradeHandler) upgradeHandler();
  }, [upgradeHandler]);

  const setUpgradeHandler = useCallback((handler: () => void) => {
    setUpgradeHandlerState(() => handler);
  }, []);

  return (
    <SubscriptionContext.Provider
      value={{
        subscription,
        loading,
        hasFeature: hasFeatureCheck,
        canUseAI,
        remainingAIPlans,
        isTrialing: subscription.status === "trialing",
        isAtLeast: (tier: TierKey) => isTierAtLeast(subscription.tier, tier),
        tierName: TIERS[subscription.tier].name,
        tierBadge: TIERS[subscription.tier].badgeLabel,
        refresh,
        openUpgrade,
        setUpgradeHandler,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
}

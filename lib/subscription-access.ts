import { supabase } from "./supabase";
import {
  TIERS,
  hasFeature as tierHasFeature,
  type FeatureKey,
  type TierKey,
} from "./subscription-tiers";

export interface SubscriptionAccessSnapshot {
  userId: string | null;
  tier: TierKey;
  status: string;
  creditBalance: number;
}

const DEFAULT_SNAPSHOT: SubscriptionAccessSnapshot = {
  userId: null,
  tier: "explorer",
  status: "guest",
  creditBalance: 0,
};

function coerceTier(value: unknown): TierKey {
  const candidate = String(value ?? "explorer") as TierKey;
  return candidate in TIERS ? candidate : "explorer";
}

export async function getCurrentUserSubscriptionSnapshot(): Promise<SubscriptionAccessSnapshot> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return DEFAULT_SNAPSHOT;

  try {
    const { data, error } = await supabase.rpc("get_user_subscription", {
      p_user_id: user.id,
    });

    if (error || !data) {
      return {
        ...DEFAULT_SNAPSHOT,
        userId: user.id,
        status: "active",
      };
    }

    const row = data as Record<string, unknown>;
    return {
      userId: user.id,
      tier: coerceTier(row.tier),
      status: String(row.status ?? "active"),
      creditBalance: Number(row.credit_balance ?? 0),
    };
  } catch {
    return {
      ...DEFAULT_SNAPSHOT,
      userId: user.id,
      status: "active",
    };
  }
}

export async function getCurrentUserTier(): Promise<TierKey> {
  const snapshot = await getCurrentUserSubscriptionSnapshot();
  return snapshot.tier;
}

export async function canCurrentUserAccessFeature(
  feature: FeatureKey,
): Promise<boolean> {
  const snapshot = await getCurrentUserSubscriptionSnapshot();
  return tierHasFeature(snapshot.tier, feature);
}

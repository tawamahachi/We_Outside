/**
 * Convenience hook for feature gating with automatic upgrade prompts.
 *
 * Usage:
 *   const { allowed, gate } = useFeatureGate('write_reviews');
 *   // gate() returns true if allowed, shows upgrade modal if not
 *   if (!gate()) return;
 */

import { useCallback } from "react";
import { useSubscription } from "@/context/SubscriptionContext";
import type { FeatureKey } from "@/lib/subscription-tiers";
import { getMinimumTierForFeature, TIERS } from "@/lib/subscription-tiers";

interface FeatureGateResult {
  /** Whether the current tier allows this feature */
  allowed: boolean;
  /** Call this to either proceed (returns true) or show upgrade modal (returns false) */
  gate: () => boolean;
  /** The minimum tier required for this feature */
  requiredTier: string;
}

export function useFeatureGate(feature: FeatureKey): FeatureGateResult {
  const { hasFeature, openUpgrade } = useSubscription();
  const allowed = hasFeature(feature);
  const requiredTierKey = getMinimumTierForFeature(feature);
  const requiredTier = TIERS[requiredTierKey].name;

  const gate = useCallback((): boolean => {
    if (allowed) return true;
    openUpgrade();
    return false;
  }, [allowed, openUpgrade]);

  return { allowed, gate, requiredTier };
}

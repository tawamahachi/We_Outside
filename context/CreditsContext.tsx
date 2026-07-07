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
import { DAILY_CREDITS, WEEKLY_CREDITS } from "@/lib/credits";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface CreditsState {
  /** Credits spent today (Harare time) */
  usedToday: number;
  dailyLimit: number;
  /** Credits spent this week (Mon–Sun, Harare time) */
  usedWeek: number;
  weeklyLimit: number;
  /** Whether the next AI action is allowed */
  allowed: boolean;
  /** ISO timestamp of the next daily reset (Harare midnight) */
  resetsAt: string | null;
}

interface CreditsContextValue {
  credits: CreditsState;
  /** Whether the credit state is still loading */
  loading: boolean;
  /** Credits left today (already clamped ≥ 0, and never above what the week allows) */
  remainingToday: number;
  /** Whether the user can spend a credit right now */
  canUseAI: () => boolean;
  /** Whether today's allowance is gone but the weekly cap is the binding limit */
  weeklyLimitHit: boolean;
  /** Refresh credit state from the DB */
  refresh: () => Promise<void>;
}

const DEFAULT_CREDITS: CreditsState = {
  usedToday: 0,
  dailyLimit: DAILY_CREDITS,
  usedWeek: 0,
  weeklyLimit: WEEKLY_CREDITS,
  allowed: true,
  resetsAt: null,
};

const CreditsContext = createContext<CreditsContextValue>({
  credits: DEFAULT_CREDITS,
  loading: true,
  remainingToday: DAILY_CREDITS,
  canUseAI: () => true,
  weeklyLimitHit: false,
  refresh: async () => {},
});

export function useCredits() {
  return useContext(CreditsContext);
}

// ─── Provider ────────────────────────────────────────────────────────────────

export function CreditsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [credits, setCredits] = useState<CreditsState>(DEFAULT_CREDITS);
  const [loading, setLoading] = useState(true);

  const loadCredits = useCallback(async () => {
    if (!user) {
      setCredits(DEFAULT_CREDITS);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc("check_ai_plan_quota", {
        p_user_id: user.id,
      });

      if (error || !data) {
        setCredits(DEFAULT_CREDITS);
        return;
      }

      const q = data as Record<string, unknown>;
      setCredits({
        usedToday: Number(q.used ?? 0),
        dailyLimit: Number(q.limit ?? DAILY_CREDITS),
        usedWeek: Number(q.used_week ?? 0),
        weeklyLimit: Number(q.weekly_limit ?? WEEKLY_CREDITS),
        allowed: Boolean(q.allowed),
        resetsAt: (q.resets_at as string) ?? null,
      });
    } catch {
      setCredits(DEFAULT_CREDITS);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadCredits();
  }, [loadCredits]);

  const canUseAI = useCallback((): boolean => credits.allowed, [credits.allowed]);

  const remainingToday = Math.max(
    0,
    Math.min(
      credits.dailyLimit - credits.usedToday,
      credits.weeklyLimit - credits.usedWeek,
    ),
  );

  const weeklyLimitHit =
    credits.usedWeek >= credits.weeklyLimit &&
    credits.usedToday < credits.dailyLimit;

  return (
    <CreditsContext.Provider
      value={{
        credits,
        loading,
        remainingToday,
        canUseAI,
        weeklyLimitHit,
        refresh: loadCredits,
      }}
    >
      {children}
    </CreditsContext.Provider>
  );
}

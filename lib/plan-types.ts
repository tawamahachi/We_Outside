/**
 * Shared itinerary/meal types.
 *
 * Extracted so both the deterministic selection engine (`lib/restaurants.ts`)
 * and the AI planner (`lib/ai-planner.ts`) can use them without a circular
 * import. `lib/ai-planner.ts` re-exports these, so existing
 * `import { AIPlan } from "@/lib/ai-planner"` call-sites keep working.
 */

export interface MealItem {
  dish: string;
  price: number;
  /** True when this item pushes the combo past the per-stop budget. */
  is_extra?: boolean;
}

export interface MealOption {
  combo_name: string;
  items: MealItem[];
  combo_total: number;
}

export interface ItineraryItem {
  time: string;
  activity: string;
  location: string;
  meal_options: MealOption[];
  estimated_cost_usd: number;
  /** Marks a non-food activity stop (cinema, bowling, park, …). */
  is_activity?: boolean;
  /** Whole-stop over-budget flag (combo cheapest option still exceeds budget). */
  over_budget?: boolean;
  /** Per-person budget allotted to this stop (for the budget meter). */
  stop_budget?: number;
}

export interface AIPlan {
  plan_title: string;
  tagline: string;
  itinerary: ItineraryItem[];
  total_estimated_spend: number;
  pro_tip: string;
  mode?: "live" | "offline";
}

export interface AIPlansResponse {
  options: AIPlan[];
}

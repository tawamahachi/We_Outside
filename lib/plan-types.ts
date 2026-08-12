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
  /** UNIT price (per portion). Line total = price × (qty ?? 1). */
  price: number;
  /** Number of portions of this dish (absent = 1). "5× Filter Coffee" is one
   *  line with qty 5, never five duplicate lines. */
  qty?: number;
  /** True when this item pushes the combo past the per-stop budget. */
  is_extra?: boolean;
}

/** Portions a line represents (qty defaults to 1). */
export function itemQty(item: Pick<MealItem, "qty">): number {
  const q = Number(item.qty);
  return Number.isFinite(q) && q >= 1 ? Math.min(12, Math.round(q)) : 1;
}

/** Line total for an item (unit price × qty). */
export function itemLineTotal(item: Pick<MealItem, "price" | "qty">): number {
  return (item.price || 0) * itemQty(item);
}

/** Sum of all line totals in a combo. */
export function comboTotal(items: Array<Pick<MealItem, "price" | "qty">>): number {
  return items.reduce((sum, it) => sum + itemLineTotal(it), 0);
}

/** Total portions across a combo (Σ qty) — used by tests/eval checks. */
export function portionCount(items: Array<Pick<MealItem, "qty">>): number {
  return items.reduce((sum, it) => sum + itemQty(it), 0);
}

/**
 * Merge duplicate lines (same dish + same unit price, case-insensitive) into a
 * single qty line, preserving first-appearance order. Guarantees the UI never
 * shows "Croissant $10" five times regardless of what the model emitted.
 * is_extra survives as "any duplicate was extra" — callers that need exact
 * budget flags re-run their flagging over the folded list.
 */
export function foldDuplicateItems(items: MealItem[]): MealItem[] {
  const out: MealItem[] = [];
  const index = new Map<string, number>();
  for (const it of items) {
    const key = `${it.dish.trim().toLowerCase()}|${it.price || 0}`;
    const at = index.get(key);
    if (at == null) {
      index.set(key, out.length);
      out.push({ ...it, qty: itemQty(it) });
    } else {
      const prev = out[at];
      prev.qty = Math.min(12, itemQty(prev) + itemQty(it));
      if (it.is_extra) prev.is_extra = true;
    }
  }
  // Drop the noise field when it's 1 so old snapshots/tests compare cleanly.
  return out.map((it) => (itemQty(it) === 1 ? { ...it, qty: undefined } : it));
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
  /** Sanitised live-promo line for this stop's venue (see lib/promos.ts).
   *  Code-owned, never read back from the model. */
  promo?: string;
  /** Activity stops only: why there's no price ("Free with your visit" /
   *  "Price at door"). Shown instead of a dollar figure. */
  cost_note?: string;
  /** The venue's own cuisine (or activity) tags — the same keys the chips are
   *  scored against. Shown on the plan cards so a pick can be read as an answer
   *  to what was tapped, instead of a name the user has to look up. */
  venue_tags?: string[];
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

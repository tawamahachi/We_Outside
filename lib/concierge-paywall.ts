import type { TierKey } from "./subscription-tiers";

/**
 * Builds the in-character "paywall teaser" reply Tari gives when a user WITHOUT
 * concierge access tries to chat. It is shown INSTEAD of calling the LLM, so it
 * costs nothing — the concierge box doubles as the upsell at the moment of
 * highest intent (right when the user asks to change something).
 *
 * - Weekly users: pitched up to Monthly (concierge is the Monthly-exclusive perk).
 * - Free users who've spent all 3 credits: pitched up to a paid plan.
 *
 * Shared by the standalone concierge tab and the itinerary refine-box so the
 * copy stays identical.
 */
export function buildConciergePaywallMessage(
  userText: string,
  tier: TierKey,
): string {
  const ack = acknowledge(userText);

  if (tier === "explorer") {
    return `${ack} I'd love to keep planning with you! ✨ You've used up your 3 free credits, though — upgrade to Monthly ($2.99) for unlimited concierge chat, or Weekly ($0.99) for unlimited instant date plans.`;
  }

  // Weekly (or any tier without the concierge feature).
  return `${ack} Fine-tuning your night with me is a Monthly perk 🌟 — upgrade for just $2.99 to unlock unlimited concierge chat and I'll sort it out right away.`;
}

/** Echo the user's intent back so the paywall lands on what they just asked for. */
function acknowledge(userText: string): string {
  const trimmed = userText.trim();
  if (!trimmed) return "Ooh, I'm on it!";
  const shortened = trimmed.length > 80 ? `${trimmed.slice(0, 77)}…` : trimmed;
  return `“${shortened}” — love that.`;
}

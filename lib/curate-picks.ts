/**
 * Curate Picks — Lifestyle curator engine
 *
 * Takes a list of pre-filtered "affordable options" and applies:
 *   1. SOUND MIND validation  (valid meal pairings)
 *   2. VIBE ALIGNMENT scoring (match requested aesthetic)
 *   3. Ranking & top-N selection
 *
 * No price recalculation — trusts the total_cost from the payload.
 */

// ─── Input types ─────────────────────────────────────────────────────────────

export type ItemType = 'main' | 'drink' | 'dessert' | 'side' | 'appetizer' | 'snack';

export interface CombinationItem {
  item: string;
  type: ItemType;
  price: number;
}

export interface AffordableOption {
  venue_name: string;
  venue_vibe_tags: string[];
  combination: CombinationItem[];
  total_cost: number;
}

export interface CurationRequest {
  requested_vibe: string;
  budget_remaining_after_transport: number;
  affordable_options: AffordableOption[];
}

// ─── Output types ────────────────────────────────────────────────────────────

export interface CuratedPick {
  rank: number;
  venue_name: string;
  combination: CombinationItem[];
  total_cost: number;
  vibe_match: 'strong' | 'moderate' | 'weak';
  reasoning: string;
}

export interface RejectedOption {
  venue_name: string;
  rejection_reasons: string[];
}

export interface CurationResult {
  status: 'success' | 'partial' | 'no_valid_options';
  requested_vibe: string;
  top_picks: CuratedPick[];
  rejected_options: RejectedOption[];
  note: string;
}

// ─── Vibe synonyms & similarity ──────────────────────────────────────────────

const VIBE_SYNONYM_MAP: Record<string, string[]> = {
  cozy:        ['cozy', 'quiet', 'intimate', 'warm', 'chill', 'relaxed', 'comfortable', 'homey'],
  intimate:    ['intimate', 'romantic', 'cozy', 'quiet', 'private', 'candlelit'],
  romantic:    ['romantic', 'intimate', 'aesthetic', 'candlelit', 'elegant', 'date night'],
  lively:      ['lively', 'loud', 'buzzy', 'energetic', 'vibrant', 'fun', 'upbeat', 'social'],
  trendy:      ['trendy', 'hip', 'modern', 'aesthetic', 'instagrammable', 'stylish', 'chic'],
  casual:      ['casual', 'relaxed', 'laid-back', 'easy-going', 'informal', 'family'],
  outdoor:     ['outdoor', 'garden', 'rooftop', 'patio', 'terrace', 'alfresco', 'open-air'],
  'fine dining': ['fine dining', 'upscale', 'elegant', 'classy', 'gourmet', 'sophisticated'],
  'live music': ['live music', 'bands', 'djs', 'music', 'entertainment', 'performance'],
  coffee:      ['coffee', 'café', 'cafe', 'espresso', 'latte', 'barista'],
  sporty:      ['sports', 'sporty', 'pub', 'bar', 'screens', 'game day'],
  aesthetic:   ['aesthetic', 'pretty', 'beautiful', 'photogenic', 'instagrammable', 'artsy'],
};

/** Normalise a vibe string → lowercase tokenised keywords */
function normaliseVibe(vibe: string): string[] {
  return vibe
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Expand a vibe phrase into a flat set of related keywords */
function expandVibeKeywords(vibe: string): Set<string> {
  const tokens = normaliseVibe(vibe);
  const expanded = new Set<string>(tokens);

  for (const token of tokens) {
    for (const [_key, synonyms] of Object.entries(VIBE_SYNONYM_MAP)) {
      if (synonyms.includes(token)) {
        for (const syn of synonyms) expanded.add(syn);
      }
    }
  }

  return expanded;
}

/**
 * Score how well a venue's tags align with the requested vibe.
 * Returns a value between 0 and 1.
 */
function scoreVibeAlignment(venueTags: string[], requestedVibe: string): number {
  if (venueTags.length === 0) return 0;

  const requestedKeywords = expandVibeKeywords(requestedVibe);
  const venueKeywords = new Set(
    venueTags.flatMap(tag => normaliseVibe(tag))
  );

  // Count matching keywords
  let matches = 0;
  for (const kw of venueKeywords) {
    if (requestedKeywords.has(kw)) matches++;
  }

  // Also check if any synonym group overlaps
  for (const tag of venueTags) {
    const tagLower = tag.toLowerCase();
    if (requestedKeywords.has(tagLower)) matches += 2; // direct tag match is worth more
  }

  // Check for ANTI-vibes (e.g. requesting "cozy" but venue is "loud")
  const antiVibeMap: Record<string, string[]> = {
    cozy: ['loud', 'lively', 'sports', 'energetic'],
    intimate: ['loud', 'lively', 'sports', 'crowded'],
    romantic: ['loud', 'sports', 'casual', 'fast food'],
    quiet: ['loud', 'lively', 'music', 'dj'],
    lively: ['quiet', 'intimate', 'private'],
  };

  let penalties = 0;
  for (const requestedToken of normaliseVibe(requestedVibe)) {
    const antis = antiVibeMap[requestedToken] || [];
    for (const venueTag of venueTags) {
      if (antis.includes(venueTag.toLowerCase())) penalties += 2;
    }
  }

  const rawScore = Math.max(0, matches - penalties);
  const maxPossible = Math.max(1, venueKeywords.size * 3);
  return Math.min(1, rawScore / maxPossible);
}

function vibeMatchLabel(score: number): 'strong' | 'moderate' | 'weak' {
  if (score >= 0.4) return 'strong';
  if (score >= 0.15) return 'moderate';
  return 'weak';
}

// ─── Sound Mind validation ───────────────────────────────────────────────────

interface SoundMindResult {
  valid: boolean;
  reasons: string[];
}

/**
 * A valid date meal must include at least one of:
 *   - A main course
 *   - Two complementary items (e.g., coffee + pastry, or 2 mains)
 *
 * Invalid:
 *   - Only side dishes
 *   - Only drinks (unless 1 drink + 1 complementary food item)
 *   - Single item that is a side
 */
function validateSoundMind(combination: CombinationItem[]): SoundMindResult {
  const reasons: string[] = [];

  if (combination.length === 0) {
    return { valid: false, reasons: ['Empty combination — no items selected.'] };
  }

  const types = combination.map(c => c.type.toLowerCase() as ItemType);
  const hasMain = types.includes('main');
  const hasDrink = types.includes('drink');
  const hasDessert = types.includes('dessert');
  const hasAppetizer = types.includes('appetizer') || types.includes('snack');
  const sideCount = types.filter(t => t === 'side').length;
  const drinkCount = types.filter(t => t === 'drink').length;
  const totalItems = types.length;

  // Rule: at least one main, OR a valid complementary pair
  if (hasMain) {
    return { valid: true, reasons: [] };
  }

  // Two mains (edge case: e.g., "2x burgers")
  const mainCount = types.filter(t => t === 'main').length;
  if (mainCount >= 2) {
    return { valid: true, reasons: [] };
  }

  // Complementary pairs: drink + dessert, drink + appetizer, dessert + appetizer
  if (hasDrink && (hasDessert || hasAppetizer)) {
    return { valid: true, reasons: [] };
  }

  if (hasDessert && hasAppetizer) {
    return { valid: true, reasons: [] };
  }

  // 2+ drinks + food = acceptable (e.g., sharing cocktails + a starter)
  if (drinkCount >= 2 && (hasDessert || hasAppetizer || sideCount > 0)) {
    return { valid: true, reasons: [] };
  }

  // ── Invalid scenarios ──

  if (sideCount === totalItems) {
    const itemNames = combination.map(c => c.item).join(', ');
    reasons.push(
      `INVALID_COMBINATION: Meal consists of ${sideCount} side dish${sideCount > 1 ? 'es' : ''} only (${itemNames}) with no main course or complementary pairing. Fails the sound mind rule.`
    );
  } else if (drinkCount === totalItems) {
    reasons.push(
      `INVALID_COMBINATION: Meal consists only of drinks with no food item. Not a complete date meal.`
    );
  } else {
    reasons.push(
      `INVALID_COMBINATION: Meal does not include a main course or a valid complementary pairing (e.g., Coffee + Pastry).`
    );
  }

  return { valid: false, reasons };
}

// ─── Main curation function ──────────────────────────────────────────────────

export function curateTopPicks(request: CurationRequest, maxPicks: number = 3): CurationResult {
  const { requested_vibe, affordable_options } = request;

  const validOptions: {
    option: AffordableOption;
    vibeScore: number;
    vibeLabel: 'strong' | 'moderate' | 'weak';
  }[] = [];

  const rejectedOptions: RejectedOption[] = [];

  // Phase 1: Validate each option
  for (const option of affordable_options) {
    const rejectionReasons: string[] = [];

    // Sound Mind check
    const soundMind = validateSoundMind(option.combination);
    if (!soundMind.valid) {
      rejectionReasons.push(...soundMind.reasons);
    }

    // Vibe alignment check
    const vibeScore = scoreVibeAlignment(option.venue_vibe_tags, requested_vibe);
    const vibeLabel = vibeMatchLabel(vibeScore);

    if (vibeLabel === 'weak') {
      const tags = option.venue_vibe_tags.map(t => `'${t}'`).join(', ');
      rejectionReasons.push(
        `VIBE_MISMATCH: Venue tags (${tags}) do not align with the requested '${requested_vibe}' vibe.`
      );
    }

    if (rejectionReasons.length > 0) {
      rejectedOptions.push({
        venue_name: option.venue_name,
        rejection_reasons: rejectionReasons,
      });
    } else {
      validOptions.push({ option, vibeScore, vibeLabel });
    }
  }

  // Phase 2: Rank valid options by vibe score (descending), then by value (total cost ↓)
  validOptions.sort((a, b) => {
    // Primary: vibe score
    if (b.vibeScore !== a.vibeScore) return b.vibeScore - a.vibeScore;
    // Secondary: better value (more food for less) → lower total cost is better
    return a.option.total_cost - b.option.total_cost;
  });

  // Phase 3: Select top N
  const topPicks: CuratedPick[] = validOptions.slice(0, maxPicks).map((entry, index) => ({
    rank: index + 1,
    venue_name: entry.option.venue_name,
    combination: entry.option.combination,
    total_cost: entry.option.total_cost,
    vibe_match: entry.vibeLabel,
    reasoning: generateReasoning(entry.option, entry.vibeLabel, requested_vibe),
  }));

  // Result
  const status: CurationResult['status'] =
    topPicks.length === 0
      ? 'no_valid_options'
      : topPicks.length < maxPicks && rejectedOptions.length > 0
        ? 'partial'
        : 'success';

  const totalValid = topPicks.length;
  const totalRejected = rejectedOptions.length;
  const totalInput = affordable_options.length;

  let note = '';
  if (status === 'no_valid_options') {
    note = `None of the ${totalInput} options passed validation. Consider expanding your budget or choosing a different vibe.`;
  } else if (status === 'partial') {
    note = `Only ${totalValid} of ${totalInput} options passed validation. ${totalRejected} option${totalRejected > 1 ? 's were' : ' was'} rejected for vibe mismatch or invalid meal combinations.`;
  } else {
    note = totalRejected > 0
      ? `${totalValid} top picks selected from ${totalInput} options. ${totalRejected} option${totalRejected > 1 ? 's were' : ' was'} rejected.`
      : `All ${totalInput} options are valid! Here are the top ${totalValid}.`;
  }

  return {
    status,
    requested_vibe,
    top_picks: topPicks,
    rejected_options: rejectedOptions,
    note,
  };
}

// ─── Reasoning generator ────────────────────────────────────────────────────

function generateReasoning(
  option: AffordableOption,
  vibeLabel: 'strong' | 'moderate' | 'weak',
  requestedVibe: string,
): string {
  const parts: string[] = [];

  // Venue description
  const venueVibes = option.venue_vibe_tags.join(', ');
  if (vibeLabel === 'strong') {
    parts.push(`A ${venueVibes} venue is an ideal setting for a ${requestedVibe.toLowerCase()} date.`);
  } else if (vibeLabel === 'moderate') {
    parts.push(`This ${venueVibes} spot offers a decent match for a ${requestedVibe.toLowerCase()} experience.`);
  }

  // Meal description
  const types = option.combination.map(c => c.type.toLowerCase());
  const items = option.combination.map(c => c.item);

  if (types.includes('main') && types.includes('drink')) {
    parts.push(`The combination of ${items.join(' and ')} makes for a well-rounded, satisfying meal.`);
  } else if (types.includes('drink') && types.includes('dessert')) {
    parts.push(`${items.join(' with ')} is a classic complementary pairing perfect for sharing.`);
  } else if (types.filter(t => t === 'main').length >= 2) {
    parts.push(`A double-main combination of ${items.join(' and ')} offers a hearty date meal.`);
  } else {
    parts.push(`${items.join(' and ')} creates a thoughtful, complementary pairing.`);
  }

  return parts.join(' ');
}

// ─── Helper for internal plan integration ────────────────────────────────────

/**
 * Re-usable scoring function for the plan API to rank stops by vibe alignment.
 * Returns 0–1.
 */
export function getVibeScore(venueTags: string[], requestedVibe: string): number {
  return scoreVibeAlignment(venueTags, requestedVibe);
}

/**
 * Quick validation for a meal combo — used by plan builder to filter out
 * combos that are just sides or invalid pairings.
 */
export function isValidMealCombo(items: { type: string }[]): boolean {
  const combo: CombinationItem[] = items.map(i => ({
    item: '',
    type: i.type.toLowerCase() as ItemType,
    price: 0,
  }));
  return validateSoundMind(combo).valid;
}

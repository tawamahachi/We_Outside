import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import * as Crypto from "expo-crypto";
import { Platform, Share } from "react-native";
import type { AIPlan } from "./ai-planner";
import type { Database, Json } from "./database.types";
import { trackEvent } from "./analytics";
import { XP_REWARDS, awardXpEvent, refreshUserBadges } from "./gamification";
import { supabase } from "./supabase";

const POLL_VOTER_TOKEN_KEY = "@we_outside_poll_voter_token_v1";
type SavedPlanRow = Database["public"]["Tables"]["saved_plans"]["Row"];
type PlanPollRow = Database["public"]["Tables"]["plan_polls"]["Row"];

export interface SavedPlanInput {
  budget: number;
  vibe: string;
  location: string;
  transport: string;
  people: number;
  stops: number;
  cuisine?: string;
  selected_index?: number;
}

export interface SavedPlanRecord {
  id: string;
  user_id: string;
  title: string;
  budget: number;
  vibe: string | null;
  location: string | null;
  transport: string | null;
  people: number;
  stops: number;
  cuisine: string | null;
  total_estimated_spend: number;
  share_token: string;
  plan_data: AIPlan;
  input_params: SavedPlanInput;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlanPollRecord {
  id: string;
  creator_id: string;
  title: string;
  question: string;
  share_token: string;
  options: AIPlan[];
  created_at: string;
  updated_at: string;
}

export interface PlanPollVote {
  id: string;
  poll_id: string;
  option_index: number;
  voter_name: string | null;
  voter_token: string;
  created_at: string;
}

function normalizeSharePath(path: string): string {
  if (!path) return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

function randomToken(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Crypto.randomUUID().slice(0, 8)}`;
}

function toJson(value: unknown): Json {
  return value as Json;
}

function mapSavedPlanRow(row: SavedPlanRow): SavedPlanRecord {
  return {
    ...row,
    plan_data: row.plan_data as unknown as AIPlan,
    input_params: row.input_params as unknown as SavedPlanInput,
  };
}

function mapPlanPollRow(row: PlanPollRow): PlanPollRecord {
  return {
    ...row,
    options: row.options as unknown as AIPlan[],
  };
}

async function getCurrentUserId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Sign in to use this feature.");
  }
  return user.id;
}

export function buildShareUrl(path: string): string {
  const cleanPath = normalizeSharePath(path);
  const configuredBase = process.env.EXPO_PUBLIC_SHARE_BASE_URL?.replace(
    /\/+$/,
    "",
  );

  if (configuredBase) {
    return `${configuredBase}${cleanPath}`;
  }

  if (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    window.location?.origin
  ) {
    return `${window.location.origin}${cleanPath}`;
  }

  return Linking.createURL(cleanPath);
}

export async function openShareSheet(
  title: string,
  url: string,
): Promise<void> {
  await Share.share({
    title,
    message: `${title}\n${url}`,
    url,
  });
}

export async function saveGeneratedPlan(
  plan: AIPlan,
  input: SavedPlanInput,
): Promise<SavedPlanRecord> {
  const userId = await getCurrentUserId();

  const payload = {
    user_id: userId,
    title: plan.plan_title,
    budget: input.budget,
    vibe: input.vibe || null,
    location: input.location || null,
    transport: input.transport || null,
    people: input.people,
    stops: input.stops,
    cuisine: input.cuisine || null,
    total_estimated_spend: plan.total_estimated_spend,
    plan_data: toJson(plan),
    input_params: toJson(input),
  };

  const { data, error } = await supabase
    .from("saved_plans")
    .insert(payload)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save plan.");
  }

  trackEvent("plan_saved", {
    plan_id: data.id,
    title: plan.plan_title,
    budget: input.budget,
    people: input.people,
    stops: input.stops,
  }).catch(() => {});

  return mapSavedPlanRow(data);
}

export async function listMySavedPlans(): Promise<SavedPlanRecord[]> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from("saved_plans")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to load your plans.");
  }

  return data.map(mapSavedPlanRow);
}

export async function getSharedPlan(
  shareToken: string,
): Promise<SavedPlanRecord | null> {
  const { data, error } = await supabase.rpc("get_shared_plan", {
    share_token_input: shareToken,
  });

  if (error) {
    throw new Error(error.message ?? "Failed to load shared plan.");
  }

  const row = Array.isArray(data) ? data[0] : data;
  return row ? mapSavedPlanRow(row) : null;
}

async function insertVisitRowsForPlan(
  plan: SavedPlanRecord,
): Promise<string[]> {
  const userId = await getCurrentUserId();
  const venueNames = Array.from(
    new Set(
      (plan.plan_data?.itinerary ?? [])
        .map((stop) => stop.location.split("·")[0]?.trim())
        .filter(Boolean),
    ),
  );

  if (venueNames.length === 0) return [];

  const { data: restaurants } = await supabase
    .from("restaurants")
    .select("id, name")
    .in("name", venueNames);

  if (!restaurants?.length) return [];

  const payload = restaurants.map((restaurant: { id: string }) => ({
    user_id: userId,
    restaurant_id: restaurant.id,
    visit_date: new Date().toISOString(),
  }));

  await supabase.from("user_visits").insert(payload);
  return restaurants.map((restaurant: { id: string }) => restaurant.id);
}

export async function setPlanCompleted(
  plan: SavedPlanRecord,
  completed: boolean,
): Promise<SavedPlanRecord> {
  const userId = await getCurrentUserId();
  const completedAt = completed ? new Date().toISOString() : null;

  const { data, error } = await supabase
    .from("saved_plans")
    .update({ completed_at: completedAt })
    .eq("id", plan.id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to update plan status.");
  }

  if (completed && !plan.completed_at) {
    const restaurantIds = await insertVisitRowsForPlan(plan).catch(() => []);
    for (const restaurantId of restaurantIds) {
      await awardXpEvent({
        eventType: "plan_visit",
        sourceKey: `plan_visit:${plan.id}:${restaurantId}`,
        points: XP_REWARDS.plan_visit,
        metadata: { planId: plan.id, restaurantId, source: "plan" },
      }).catch(() => {});
    }
    await refreshUserBadges().catch(() => {});
  }

  trackEvent("plan_completion_toggled", {
    plan_id: plan.id,
    completed,
  }).catch(() => {});

  return mapSavedPlanRow(data);
}

export async function trackSharedPlan(
  planId: string,
  shareToken?: string,
): Promise<void> {
  trackEvent("plan_shared", {
    plan_id: planId,
    share_token: shareToken ?? null,
  }).catch(() => {});
  await awardXpEvent({
    eventType: "shared_plan",
    sourceKey: `shared_plan:${planId}`,
    points: XP_REWARDS.shared_plan,
    metadata: { planId, shareToken: shareToken ?? null },
  }).catch(() => {});
  await refreshUserBadges().catch(() => {});
}

export async function createPlanPoll(
  options: AIPlan[],
  meta: { title: string; question?: string },
): Promise<PlanPollRecord> {
  const creatorId = await getCurrentUserId();

  const { data, error } = await supabase
    .from("plan_polls")
    .insert({
      creator_id: creatorId,
      title: meta.title,
      question: meta.question ?? "Which move are we doing?",
      options: toJson(options),
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create group poll.");
  }

  trackEvent("plan_poll_created", {
    poll_id: data.id,
    option_count: options.length,
  }).catch(() => {});

  return mapPlanPollRow(data);
}

export async function getSharedPoll(
  shareToken: string,
): Promise<PlanPollRecord | null> {
  const { data, error } = await supabase.rpc("get_shared_poll", {
    share_token_input: shareToken,
  });

  if (error) {
    throw new Error(error.message ?? "Failed to load poll.");
  }

  const row = Array.isArray(data) ? data[0] : data;
  return row ? mapPlanPollRow(row) : null;
}

export async function listPollVotes(pollId: string): Promise<PlanPollVote[]> {
  const { data, error } = await supabase
    .from("plan_poll_votes")
    .select("*")
    .eq("poll_id", pollId)
    .order("created_at", { ascending: true });

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to load poll votes.");
  }

  return data as PlanPollVote[];
}

export async function getPollVoterToken(): Promise<string> {
  try {
    const userId = await getCurrentUserId();
    return `usr_${userId}`;
  } catch {
    // Falls through to use anonymous token
  }

  const existing = await AsyncStorage.getItem(POLL_VOTER_TOKEN_KEY);
  if (existing) return existing;

  const next = randomToken("voter");
  await AsyncStorage.setItem(POLL_VOTER_TOKEN_KEY, next);
  return next;
}

export async function castPollVote(params: {
  pollId: string;
  optionIndex: number;
  voterName?: string;
}): Promise<PlanPollVote> {
  const voterToken = await getPollVoterToken();

  // Writes go through a SECURITY DEFINER RPC (migration 20260704000000): it
  // derives the token from auth.uid() for signed-in users and rejects spoofed
  // "usr_" tokens from anonymous callers, so a share link can't be used to
  // overwrite someone else's vote. ponytail: cast — cast_poll_vote isn't in the
  // generated types yet (regenerate with `supabase gen types`).
  const { data, error } = await (supabase as any).rpc("cast_poll_vote", {
    p_poll_id: params.pollId,
    p_option_index: params.optionIndex,
    p_voter_name: params.voterName?.trim() || null,
    p_voter_token: voterToken,
  });

  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) {
    throw new Error(error?.message ?? "Failed to cast vote.");
  }

  trackEvent("plan_poll_vote_cast", {
    poll_id: params.pollId,
    option_index: params.optionIndex,
  }).catch(() => {});

  return row as PlanPollVote;
}

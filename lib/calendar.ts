import * as Linking from "expo-linking";
import type { AIPlan } from "./ai-planner";

function parseTimeLabel(raw?: string): { hour: number; minute: number } {
  const match = String(raw ?? "").match(/(\d{1,2})(?::(\d{2}))?/);
  const hour = Number(match?.[1] ?? 19);
  const minute = Number(match?.[2] ?? 0);
  return {
    hour: Number.isFinite(hour) ? hour : 19,
    minute: Number.isFinite(minute) ? minute : 0,
  };
}

function toCalendarStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function getNextEventWindow(plan: AIPlan): { start: Date; end: Date } {
  const { hour, minute } = parseTimeLabel(plan.itinerary?.[0]?.time);
  const start = new Date();
  start.setSeconds(0, 0);
  start.setHours(hour, minute, 0, 0);
  if (start.getTime() <= Date.now()) {
    start.setDate(start.getDate() + 1);
  }

  const end = new Date(start);
  end.setHours(end.getHours() + Math.max(plan.itinerary?.length ?? 1, 2));
  return { start, end };
}

export function buildCalendarDraftUrl(plan: AIPlan): string {
  const { start, end } = getNextEventWindow(plan);
  const details = [
    plan.tagline,
    "",
    ...(plan.itinerary ?? []).map(
      (item) =>
        `${item.time} - ${item.location}: ${item.activity} ($${item.estimated_cost_usd})`,
    ),
  ].join("\n");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: plan.plan_title,
    details,
    dates: `${toCalendarStamp(start)}/${toCalendarStamp(end)}`,
    location: plan.itinerary?.[0]?.location ?? "We Outside",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export async function openPlanCalendarDraft(plan: AIPlan): Promise<void> {
  await Linking.openURL(buildCalendarDraftUrl(plan));
}

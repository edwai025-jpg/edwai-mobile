import type { UsageInfo } from "./api";

/* Question meter rules, copied from the web header card (src-frontend/components/HeaderUsageCard.jsx).
   See the "EDUwAI Question Meter — Mobile UI and Shared API Handoff" (6 Dec 2026). Read-only: the
   backend counts questions and moves the cycle; the app never deducts, resets or invents a quota. */

/** Tier badge colours. Only these four slugs have colours; anything else (institute, new tiers) uses free's. */
const TIER_BADGES: Record<string, { bg: string; text: string; border: string }> = {
  free: { bg: "#ede9fe", text: "#4c1d95", border: "#c4b5fd" },
  tier1: { bg: "#dbeafe", text: "#1e40af", border: "#93c5fd" },
  tier2: { bg: "#d1fae5", text: "#065f46", border: "#6ee7b7" },
  tier3: { bg: "#fef3c7", text: "#78350f", border: "#fcd34d" },
};
export function tierBadgeColors(slug: string | undefined) {
  return TIER_BADGES[slug ?? ""] ?? TIER_BADGES.free;
}

/** Bar width: the server's percent_used, clamped to 0–100 for display only. */
export function meterPercent(usage: UsageInfo): number {
  const p = usage.percent_used;
  return typeof p === "number" && Number.isFinite(p) ? Math.max(0, Math.min(100, p)) : 0;
}

/** Header-card thresholds (the larger Profile meter uses different ones; don't mix them). */
export function meterBarColor(percent: number): string {
  return percent >= 90 ? "#f87171" : percent >= 70 ? "#fbbf24" : "#a78bfa";
}

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** False when essential numbers are missing or malformed: the meter then shows "unavailable"
 *  instead of asserting a quota. A limit of 0 is valid and shown as 0. */
export function isUsageComplete(usage: unknown): usage is UsageInfo {
  if (!usage || typeof usage !== "object") return false;
  const u = usage as UsageInfo;
  return isCount(u.questions_used) && isCount(u.question_limit);
}

/** Backend timestamps are UTC. Strings without "Z" or an offset are read as UTC, not device time. */
export function parseBackendDate(value: string | null | undefined): Date | null {
  if (!value || typeof value !== "string") return null;
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value.trim());
  const iso = hasZone ? value.trim() : `${value.trim()}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "15 Dec" (en-IN, day + short month), as on the web card. */
export function formatCycleDate(d: Date): string {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
/** "15 December 2026", for screen readers. */
export function formatCycleDateLong(d: Date): string {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

/** Truthful label for period_end. Never says "Renews" — period_end is not a guaranteed next charge. */
export function cycleLabel(usage: UsageInfo): "Resets" | "Active until" | "Cycle ends" {
  const slug = usage.tier_slug ?? "free";
  if (slug === "free" || slug === "institute" || usage.status === "institute" || usage.status === "free") return "Resets";
  if (usage.cancellation_state && usage.cancellation_state !== "none") return "Active until";
  return "Cycle ends";
}

/** e.g. "Starter plan. 68 of 2000 questions used. Cycle ends 15 December 2026." */
export function meterAccessibilityLabel(usage: UsageInfo, stale: boolean): string {
  const name = usage.tier_name?.trim() || "Current";
  const end = parseBackendDate(usage.period_end);
  const remaining = Math.max(0, usage.question_limit - usage.questions_used);
  return [
    `${name} plan.`,
    `${usage.questions_used} of ${usage.question_limit} questions used, ${remaining} left.`,
    end ? `${cycleLabel(usage)} ${formatCycleDateLong(end)}.` : "",
    stale ? "This may be out of date." : "",
  ].filter(Boolean).join(" ");
}

/** Neutral copy for a 402 from a question route. No plans, prices or purchase links in the apps. */
export const ALLOWANCE_USED_MESSAGE = "Your current question allowance is used up.";

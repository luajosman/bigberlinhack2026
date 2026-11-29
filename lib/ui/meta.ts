import {
  Building,
  CircleCheck,
  CircleDashed,
  CircleUserRound,
  Fan,
  Flame,
  Gauge,
  House,
  Image as ImageIcon,
  Images,
  PlugZap,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { ItemResult, ItemSpec, ItemStatus } from "@/lib/types";

/** Status is carried by icon shape first, colour second. */
export const STATUS_META: Record<ItemStatus, { label: string; icon: LucideIcon; text: string; dot: string }> = {
  filled: { label: "Filled", icon: CircleCheck, text: "text-emerald-600", dot: "bg-emerald-500" },
  missing: { label: "Missing", icon: CircleDashed, text: "text-zinc-400", dot: "bg-zinc-300" },
  conflict: { label: "Conflict", icon: TriangleAlert, text: "text-accent-500", dot: "bg-accent-500" },
  needs_human: { label: "Needs review", icon: CircleUserRound, text: "text-sky-600", dot: "bg-sky-500" },
};

export const FLAG_LEVEL_META = {
  high: { label: "High", dot: "bg-rose-600", text: "text-rose-700" },
  medium: { label: "Medium", dot: "bg-accent-500", text: "text-accent-700" },
  low: { label: "Low", dot: "bg-zinc-400", text: "text-zinc-600" },
} as const;

export const FLAG_KIND_LABEL = {
  missing: "Missing",
  conflict: "Conflict",
  overlooked: "Easy to overlook",
  quality: "Photo quality",
} as const;

export const FLAG_ORIGIN_LABEL = {
  rule: "Domain rule",
  coverage: "Coverage check",
  review: "AI review",
  fuse: "Cross-check",
} as const;

/** Placeholder icon per photo subject, used until real images exist. */
export const SUBJECT_META: Record<string, { icon: LucideIcon; label: string }> = {
  roof: { icon: House, label: "Roof" },
  roof_tiles: { icon: Images, label: "Roof tiles" },
  meter_cabinet: { icon: PlugZap, label: "Meter cabinet" },
  meter: { icon: Gauge, label: "Meter" },
  house_connection_box: { icon: PlugZap, label: "Connection box" },
  heating_system: { icon: Flame, label: "Heating" },
  heat_pump_location: { icon: Fan, label: "HP location" },
  building_exterior: { icon: Building, label: "Exterior" },
  other: { icon: ImageIcon, label: "Photo" },
};

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function humanizeKey(key: string): string {
  const s = key.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatTime(seconds?: number): string {
  if (seconds === undefined) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Deterministic (UTC) so server and client render the same string. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Checklist: Basic customer info" → "Basic customer info" */
export function shortSegmentTitle(title: string): string {
  return title.replace(/^.*?:\s*/, "");
}

export function isEmptyValue(v: unknown): boolean {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}

/**
 * Where an answer stands in the human review:
 * - accepted: a person set or accepted it (origin "user"); re-runs never overwrite it
 * - suggested: the pipeline filled it, nobody has looked at it yet
 * - open: no answer yet, or sources disagree, or it needs a human
 */
export type ReviewState = "accepted" | "suggested" | "open";

export function reviewStateOf(result?: ItemResult): ReviewState {
  if (!result || result.status !== "filled" || isEmptyValue(result.value)) return "open";
  return result.origin === "user" ? "accepted" : "suggested";
}

/** Items a person reviews. Signatures happen on site and can't be filled here. */
export function isReviewable(item: ItemSpec): boolean {
  return item.type !== "title" && item.type !== "description" && item.type !== "signature";
}

export const REVIEW_LABEL: Record<ReviewState, string> = {
  accepted: "Accepted",
  suggested: "AI suggestion",
  open: "Open",
};

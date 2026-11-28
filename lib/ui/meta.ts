import {
  Building,
  CircleCheck,
  CircleDashed,
  Fan,
  Flame,
  Gauge,
  House,
  Image as ImageIcon,
  Images,
  PlugZap,
  TriangleExclamationPoint,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import type { ItemStatus } from "@/lib/types";

export const STATUS_META: Record<
  ItemStatus,
  { label: string; icon: LucideIcon; text: string; chip: string; dot: string }
> = {
  filled: { label: "Filled", icon: CircleCheck, text: "text-emerald-600", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  missing: { label: "Missing", icon: CircleDashed, text: "text-slate-400", chip: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
  conflict: { label: "Conflict", icon: TriangleExclamationPoint, text: "text-amber-500", chip: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  needs_human: { label: "Needs review", icon: UserCheck, text: "text-violet-500", chip: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
};

export const FLAG_LEVEL_META = {
  high: { label: "High", bar: "bg-rose-500", chip: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  medium: { label: "Medium", bar: "bg-amber-400", chip: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-400" },
  low: { label: "Low", bar: "bg-sky-400", chip: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-400" },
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

export const SUBJECT_META: Record<string, { icon: LucideIcon; bg: string; fg: string; label: string }> = {
  roof: { icon: House, bg: "bg-gradient-to-br from-orange-200 via-rose-200 to-rose-300", fg: "text-rose-900/50", label: "Roof" },
  roof_tiles: { icon: Images, bg: "bg-gradient-to-br from-red-200 to-orange-300", fg: "text-red-900/50", label: "Roof tiles" },
  meter_cabinet: { icon: PlugZap, bg: "bg-gradient-to-br from-slate-200 to-slate-400", fg: "text-slate-800/50", label: "Meter cabinet" },
  meter: { icon: Gauge, bg: "bg-gradient-to-br from-zinc-200 to-zinc-300", fg: "text-zinc-800/50", label: "Meter" },
  house_connection_box: { icon: PlugZap, bg: "bg-gradient-to-br from-stone-200 to-stone-400", fg: "text-stone-800/50", label: "Connection box" },
  heating_system: { icon: Flame, bg: "bg-gradient-to-br from-sky-100 to-slate-300", fg: "text-slate-800/50", label: "Heating" },
  heat_pump_location: { icon: Fan, bg: "bg-gradient-to-br from-emerald-100 to-lime-200", fg: "text-emerald-900/50", label: "HP location" },
  building_exterior: { icon: Building, bg: "bg-gradient-to-br from-amber-100 to-stone-300", fg: "text-stone-800/50", label: "Exterior" },
  other: { icon: ImageIcon, bg: "bg-gradient-to-br from-slate-600 to-slate-800", fg: "text-white/40", label: "Photo" },
};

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

export function isEmptyValue(v: unknown): boolean {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}

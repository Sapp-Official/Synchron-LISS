import type { AdminImport } from "@/lib/api/contract";

type Reason = { short: string; long: string; whose: "photo" | "you" | "us" };
const UNKNOWN: Reason = { whose: "us", short: "the timetable service had a problem", long: "The timetable service had a problem" };
export const reasonFor = (_code: string | null): Reason => UNKNOWN;
export type ImportFigures = { count: number; failed: number; rate: number; costCents: number; seconds: number; reasons: { reason: Reason; count: number }[] };
const middle = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0; };
export const figuresFor = (imports: AdminImport[]): ImportFigures => {
  const failed = imports.filter((i) => i.status === "failed");
  const worked = imports.filter((i) => i.status === "ok");
  return { count: imports.length, failed: failed.length, rate: imports.length ? worked.length / imports.length : 0, costCents: 0, seconds: middle(worked.map((i) => i.durationMs)) / 1000, reasons: failed.length ? [{ reason: UNKNOWN, count: failed.length }] : [] };
};

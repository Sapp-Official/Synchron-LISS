import "server-only";
import { bellScheduleSchema, type BellSchedule, type BellSlot, type SchoolData, type SlotKind } from "@/lib/timetable/types";
import type { Db } from "./db";
import { lissBellTime } from "./db/schema";

type LissBellRow = {
  Period?: unknown;
  StartTime?: unknown;
  EndTime?: unknown;
  Type?: unknown;
  DayNumber?: unknown;
  DayName?: unknown;
  TtStructure?: unknown;
};

/** Normalises "8:55" or "08:55:00" to "HH:MM", or null when unreadable. */
const toClock = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};

const toKind = (period: string, rawType: unknown): SlotKind => {
  const type = typeof rawType === "string" ? rawType.trim().toUpperCase() : "";
  if (type === "T") return "class";
  if (type === "B" || type === "R") return "break";
  if (type === "H" || type === "RC") return "home";
  const lower = period.toLowerCase();
  if (/recess|lunch|break/.test(lower)) return "break";
  if (/roll|hive|home|tutor|assembly/.test(lower)) return "home";
  return "class";
};

/** Turns stored LISS bell times into a BellSchedule when they form a valid, non-overlapping day. */
export const buildLissBellSchedule = (rows: { data: unknown }[]): BellSchedule | null => {
  if (!rows.length) return null;
  const parsed = rows.map((row) => row.data as LissBellRow);
  const firstDay = parsed.find((r) => r.DayNumber !== undefined)?.DayNumber ?? parsed.find((r) => r.DayName !== undefined)?.DayName;
  const dayRows = firstDay === undefined
    ? parsed
    : parsed.filter((r) => (r.DayNumber !== undefined ? r.DayNumber === firstDay : r.DayName === firstDay));

  const seen = new Set<string>();
  const slots: BellSlot[] = [];
  for (const r of dayRows) {
    const period = typeof r.Period === "string" || typeof r.Period === "number" ? String(r.Period).trim() : "";
    const id = period.slice(0, 8);
    const start = toClock(r.StartTime);
    const end = toClock(r.EndTime);
    if (!id || !start || !end || end <= start || seen.has(id)) continue;
    seen.add(id);
    const kind = toKind(period, r.Type);
    const label = /^\d+$/.test(period) ? `Period ${period}` : period.slice(0, 24);
    slots.push({ id, label, kind, start, end });
  }
  if (!slots.length) return null;
  slots.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));

  const result = bellScheduleSchema.safeParse({
    id: "liss-default",
    name: "LISS bell times",
    yearGroups: [7, 8, 9, 10, 11, 12],
    slots,
  });
  return result.success ? result.data : null;
};

/** Overlays LISS bell times onto the school's schedule when valid rows exist in the database. */
export const withLissBells = async (db: Db, school: SchoolData): Promise<SchoolData> => {
  const rows = await db.select({ data: lissBellTime.data }).from(lissBellTime);
  const schedule = buildLissBellSchedule(rows);
  if (!schedule) return school;
  return { ...school, schedules: [schedule] };
};

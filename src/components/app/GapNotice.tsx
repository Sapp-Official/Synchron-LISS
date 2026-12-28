"use client";

import type { TodayView } from "@/lib/client/day";
import { Notice } from "../ui/Page";

const words = (view: { gap: TodayView["gap"]; year: number; shown: { week: "A" | "B" | null } }): string | null => {
  const week = view.shown.week;
  switch (view.gap) {
    case "no-timetable":
      return "These are your school’s bells. Your classes appear automatically once your school syncs timetables.";
    case "old-timetable":
      return `Your timetable is from last year, so it isn’t shown. Your ${view.year} classes appear once your school syncs them.`;
    case "missing-week":
      return `Week ${week} isn’t here yet, so only the bells are shown.`;
    default:
      return null;
  }
};

/** Says why classes are missing. Nothing when they aren't. */
export const GapNotice = ({ view, className }: { view: { gap: TodayView["gap"]; year: number; shown: { week: "A" | "B" | null } }; className?: string }) => {
  const text = words(view);
  if (!text) return null;
  return <Notice className={className}>{text}</Notice>;
};

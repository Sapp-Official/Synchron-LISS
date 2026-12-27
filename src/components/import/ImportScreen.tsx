"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useBundle } from "@/lib/client/app";
import { useToday } from "@/lib/client/clock";
import { EMPTY, fromTimetable, hasClasses } from "@/lib/client/import/editor";
import { scheduleFor, schoolYearFor } from "@/lib/timetable/engine";
import type { Week } from "@/lib/timetable/types";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/Page";
import { Bar } from "./Bar";
import { Editor } from "./Editor";

/** Timetable entry is manual. LISS provider syncs handle school data; students can still edit their own week here. */
export const ImportScreen = () => {
  const router = useRouter();
  const params = useSearchParams();
  const { school, timetable, user } = useBundle();
  const today = useToday();
  const schedule = scheduleFor(school, user.yearGroup ?? 0);
  const yearGroup = user.yearGroup ?? 9;
  const schoolYear = schoolYearFor(school, today);
  const requested = params.get("week") === "B" ? "B" : params.get("week") === "A" ? "A" : null;
  const week: Week = requested ?? "A";
  const saved = timetable?.schoolYear === schoolYear && timetable.yearGroup === yearGroup ? timetable : null;
  const slot = schedule && hasClasses(saved, week, schedule) ? `edit-${week}` as const : "new";
  const work = useMemo(() => ({
    userId: user.id,
    origin: slot === "new" ? "hand" as const : "edit" as const,
    yearGroup,
    schoolYear,
    letter: week,
    letterNote: null,
    notices: [],
    week: schedule ? fromTimetable(saved, week, schedule) : EMPTY,
    boxes: null,
    asked: true,
  }), [user.id, slot, yearGroup, schoolYear, week, schedule, saved]);

  if (!schedule) return <div className="start"><Bar onClose={() => router.push("/today")} /><EmptyState title={`Year ${yearGroup} isn’t ready yet`} action={<Button variant="primary" href="/today">Go to Today</Button>}>Your year runs to different bells, and we don’t have those yet.</EmptyState></div>;
  return <Editor slot={slot} work={work} restored={false} schedule={schedule} landing={false} onClose={() => router.push("/today")} onSaved={() => router.push("/today")} />;
};

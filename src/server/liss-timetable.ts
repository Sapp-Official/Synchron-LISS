import "server-only";
import { createHmac } from "node:crypto";
import { eq, inArray, or } from "drizzle-orm";
import { schoolYearFor, termAt, weekLetterAt } from "@/lib/timetable/engine";
import { sydneyTime, weekdayOf } from "@/lib/timetable/time";
import type { Timetable } from "@/lib/timetable/types";
import type { Db } from "./db";
import { classMembership, dailyVariation, lissCalendar, lissClass, studentIdentity, teacher, timetableLesson } from "./db/schema";
import { getSchoolData } from "./timetables";

/** Which day of the timetable's cycle a date is, 1 to 10: what the provider's calendar says, or else what the school's terms say. */
const cycleDayOf = async (db: Db, schoolId: string, date: string): Promise<number | null> => {
  const [sent] = await db.select({ data: lissCalendar.data }).from(lissCalendar).where(eq(lissCalendar.id, date));
  if (sent) return Number((sent.data as { DayNumber?: unknown }).DayNumber) || null;
  const term = termAt(await getSchoolData(db, schoolId), date);
  const weekday = weekdayOf(date);
  return term && weekday <= 5 ? weekday + (weekLetterAt(term, date) === "B" ? 5 : 0) : null;
};

/** Builds a student's timetable from LISS data, merging daily variations for the requested date. */
export const getLissTimetable = async (
  db: Db,
  person: { email: string; emailVerified: boolean; schoolId: string; yearGroup: number | null },
  requestedDate?: string | null,
): Promise<Timetable | null> => {
  const salt = process.env.LISS_HASH_SALT;
  if (!salt || !person.emailVerified) return null;
  const emailHash = createHmac("sha256", salt).update(person.email.trim().toLowerCase()).digest("hex");
  const date = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : sydneyTime().date;
  const identities = await db.select({ studentIdHash: studentIdentity.studentIdHash }).from(studentIdentity).where(eq(studentIdentity.emailHash, emailHash));
  if (!identities.length) return null;
  const memberships = await db.select({ classCode: classMembership.classCode }).from(classMembership).where(inArray(classMembership.studentIdHash, identities.map((identity) => identity.studentIdHash)));
  const codes = memberships.map((m) => m.classCode);
  if (!codes.length) return null;
  const lessons = await db.select().from(timetableLesson).where(inArray(timetableLesson.classCode, codes));
  const changes = await db.select().from(dailyVariation).where(eq(dailyVariation.date, date));
  const classes = await db.select().from(lissClass).where(inArray(lissClass.classCode, codes));
  const staffIds = [...new Set([...lessons.map((l) => l.teacherId), ...changes.map((c) => c.teacherId)].filter((v): v is string => Boolean(v)).flatMap((value) => value.split(",").map((part) => part.trim()).filter(Boolean)))];
  const staff = staffIds.length ? await db.select().from(teacher).where(or(inArray(teacher.teacherId, staffIds), inArray(teacher.code, staffIds))) : [];
  const staffNames = new Map<string, string>();
  for (const personRow of staff) {
    staffNames.set(personRow.teacherId, personRow.displayName);
    if (personRow.code) staffNames.set(personRow.code, personRow.displayName);
  }
  const schoolData = await getSchoolData(db, person.schoolId);
  const schoolYear = schoolYearFor(schoolData, date);
  const cycleDay = changes.length ? await cycleDayOf(db, person.schoolId, date) : null;
  const names = new Map(classes.map((c) => [c.classCode, c.className || c.subjectCode || c.classCode]));
  const variation = new Map(changes.map((c) => [`${c.classCode}:${c.period}`, c]));
  const subjectNames = [...new Set(lessons.map((l) => (names.get(l.classCode) ?? l.classCode).slice(0, 60)))];
  const subjectIds = new Map(subjectNames.map((name) => [name, name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "class"]));
  return {
    yearGroup: person.yearGroup ?? 9,
    schoolYear,
    subjects: subjectNames.map((name, i) => ({ id: subjectIds.get(name)!, name, short: name.slice(0, 12), colour: i % 12 })),
    lessons: lessons.map((l) => {
      const day = Math.max(1, l.day);
      // A change is for one date, so it only touches that day of the cycle.
      const change = l.day === cycleDay ? variation.get(`${l.classCode}:${l.period}`) : undefined;
      const subject = (names.get(l.classCode) ?? l.classCode).slice(0, 60);
      const baseTeacherKeys = (l.teacherId ?? "").split(",").map((k) => k.trim()).filter(Boolean);
      const changeTeacherKeys = (change?.teacherId ?? "").split(",").map((k) => k.trim()).filter(Boolean);
      const teacherKeys = changeTeacherKeys.length ? changeTeacherKeys : baseTeacherKeys;
      const teacherNames = teacherKeys.map((k) => staffNames.get(k)).filter((name): name is string => Boolean(name));
      const baseRoom = l.room ?? null;
      const changeRoom = change?.room?.split(",")[0]?.trim() || null;
      const room = changeRoom ?? baseRoom;
      return {
        week: day > 5 ? "B" : "A",
        weekday: ((day - 1) % 5) + 1,
        slotId: l.period.slice(0, 8),
        subjectId: subjectIds.get(subject)!,
        teacher: teacherNames.length ? teacherNames.join(", ") : null,
        room,
        ...(changeRoom && changeRoom !== baseRoom ? { roomChanged: true } : {}),
        ...(changeTeacherKeys.length && changeTeacherKeys.join(",") !== baseTeacherKeys.join(",") ? { teacherChanged: true } : {}),
      };
    }),
  } as Timetable;
};

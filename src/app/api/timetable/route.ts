import { eq, inArray, or } from "drizzle-orm";
import { createHmac } from "node:crypto";
import { termAt, weekLetterAt } from "@/lib/timetable/engine";
import { sydneyTime, weekdayOf } from "@/lib/timetable/time";
import { timetablePutSchema } from "@/lib/api/contract";
import { classMembership, dailyVariation, lissCalendar, lissClass, studentIdentity, teacher, timetable, timetableLesson } from "@/server/db/schema";
import { route } from "@/server/http/route";
import { getSchoolData, saveTimetable } from "@/server/timetables";
import type { Db } from "@/server/db";

/** Which day of the timetable's cycle a date is, 1 to 10: what the provider's calendar says, or else what the school's terms say. */
const cycleDayOf = async (db: Db, schoolId: string, date: string): Promise<number | null> => {
  const [sent] = await db.select({ data: lissCalendar.data }).from(lissCalendar).where(eq(lissCalendar.id, date));
  if (sent) return Number((sent.data as { DayNumber?: unknown }).DayNumber) || null;
  const term = termAt(await getSchoolData(db, schoolId), date);
  const weekday = weekdayOf(date);
  return term && weekday <= 5 ? weekday + (weekLetterAt(term, date) === "B" ? 5 : 0) : null;
};

export const GET = route({ access: "user", brake: { name: "timetable-read", max: 60, seconds: 60 } }, async ({ db, user, url }) => {
  const salt = process.env.LISS_HASH_SALT;
  if (!salt || !user.emailVerified) return { timetable: null };
  const emailHash = createHmac("sha256", salt).update(user.email.trim().toLowerCase()).digest("hex");
  const requestedDate = url.searchParams.get("date");
  const date = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : sydneyTime().date;
  const identities = await db.select({ studentIdHash: studentIdentity.studentIdHash }).from(studentIdentity).where(eq(studentIdentity.emailHash, emailHash));
  if (!identities.length) return { timetable: null };
  const memberships = await db.select({ classCode: classMembership.classCode }).from(classMembership).where(inArray(classMembership.studentIdHash, identities.map((identity) => identity.studentIdHash)));
  const codes = memberships.map((m) => m.classCode);
  if (!codes.length) return { timetable: null };
  const lessons = await db.select().from(timetableLesson).where(inArray(timetableLesson.classCode, codes));
  const changes = await db.select().from(dailyVariation).where(eq(dailyVariation.date, date));
  const classes = await db.select().from(lissClass).where(inArray(lissClass.classCode, codes));
  const staffIds = [...new Set([...lessons.map((l) => l.teacherId), ...changes.map((c) => c.teacherId)].filter((v): v is string => Boolean(v)).flatMap((value) => value.split(",").map((part) => part.trim()).filter(Boolean)))];
  const staff = staffIds.length ? await db.select().from(teacher).where(or(inArray(teacher.teacherId, staffIds), inArray(teacher.code, staffIds))) : [];
  const staffNames = new Map<string, string>();
  for (const person of staff) {
    staffNames.set(person.teacherId, person.displayName);
    if (person.code) staffNames.set(person.code, person.displayName);
  }
  const cycleDay = changes.length ? await cycleDayOf(db, user.schoolId, date) : null;
  const names = new Map(classes.map((c) => [c.classCode, c.className || c.subjectCode || c.classCode]));
  const variation = new Map(changes.map((c) => [`${c.classCode}:${c.period}`, c]));
  const subjectNames = [...new Set(lessons.map((l) => (names.get(l.classCode) ?? l.classCode).slice(0, 60)))];
  const subjectIds = new Map(subjectNames.map((name) => [name, name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "class"]));
  const timetableData = {
    yearGroup: user.yearGroup ?? 9,
    schoolYear: Number(date.slice(0, 4)),
    subjects: subjectNames.map((name, i) => ({ id: subjectIds.get(name)!, name, short: name.slice(0, 12), colour: i % 12 })),
    lessons: lessons.map((l) => {
      const day = Math.max(1, l.day);
      // A change is for one date, so it only touches that day of the cycle.
      const change = l.day === cycleDay ? variation.get(`${l.classCode}:${l.period}`) : undefined;
      const subject = (names.get(l.classCode) ?? l.classCode).slice(0, 60);
      const teacherKey = (change?.teacherId ?? l.teacherId ?? "").split(",")[0].trim();
      return { week: day > 5 ? "B" : "A", weekday: ((day - 1) % 5) + 1, slotId: l.period.slice(0, 8), subjectId: subjectIds.get(subject)!, teacher: staffNames.get(teacherKey) ?? null, room: change?.room?.split(",")[0] ?? l.room ?? null };
    }),
  };
  return { timetable: timetableData };
});

export const PUT = route({ access: "user", body: timetablePutSchema, maxBytes: 64_000 }, async ({ db, user, body }) => ({
  timetable: await saveTimetable(db, user.id, user.schoolId, body.timetable),
}));

export const DELETE = route({ access: "user" }, async ({ db, user }) => {
  await db.delete(timetable).where(eq(timetable.userId, user.id));
});

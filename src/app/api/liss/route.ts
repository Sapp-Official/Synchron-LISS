import { createHmac, timingSafeEqual } from "node:crypto";
import { and, gte, inArray, lte, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb } from "@/server/db";
import { classMembership, dailyVariation, lissBellTime, lissCalendar, lissClass, studentIdentity, teacher, timetableLesson } from "@/server/db/schema";
import { log } from "@/server/log";
import { sydneyTime } from "@/lib/timetable/time";

export const runtime = "nodejs";
export const maxDuration = 30;

type Obj = Record<string, unknown>;
type Rpc = { method?: unknown; params?: unknown; id?: unknown; jsonrpc?: unknown };
const obj = (x: unknown): Obj => x !== null && typeof x === "object" && !Array.isArray(x) ? x as Obj : {};
const field = (x: Obj, ...names: string[]) => { for (const name of names) if (x[name] !== undefined && x[name] !== null) return x[name]; };
const str = (x: Obj, ...names: string[]) => { const v = field(x, ...names); return typeof v === "string" || typeof v === "number" ? String(v) : ""; };
const arr = (x: unknown): Obj[] => Array.isArray(x) ? x.filter((v) => v !== null && typeof v === "object" && !Array.isArray(v)) as Obj[] : [];
const asText = (x: unknown) => x === undefined || x === null || x === "" ? null : String(x);
const rpc = (request: Rpc, result: unknown) => Response.json({ ...(request.jsonrpc === "2.0" ? { jsonrpc: "2.0" } : {}), result, id: request.id ?? null });
const fault = (request: Rpc, code: number, message: string, status = 200) => Response.json({ ...(request.jsonrpc === "2.0" ? { jsonrpc: "2.0" } : {}), error: { code, message }, id: request.id ?? null }, { status });
const hash = (salt: string, value: string) => createHmac("sha256", salt).update(value).digest("hex");
const equal = (provided: unknown, expected: string | undefined) => {
  if (typeof provided !== "string" || !expected) return false;
  const a = Buffer.from(provided); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
const chunks = <T,>(values: T[], size = 500) => Array.from({ length: Math.ceil(values.length / size) }, (_, i) => values.slice(i * size, (i + 1) * size));
/** What was just sent, for updating a row that's already there. Naming the column itself would only write its old value back. */
const incoming = (column: PgColumn) => sql.raw(`excluded."${column.name}"`);
/** One row for each key, because Postgres won't change the same row twice in one go. The last one sent wins, unless they can be joined. */
const once = <T,>(values: T[], key: (value: T) => string, join: (first: T, next: T) => T = (_, next) => next): T[] => {
  const kept = new Map<string, T>();
  for (const value of values) { const id = key(value); const first = kept.get(id); kept.set(id, first === undefined ? value : join(first, value)); }
  return [...kept.values()];
};
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const dateKey = (value: unknown) => {
  if (typeof value !== "string") return "";
  const compact = /^(\d{4})(\d{2})(\d{2})(?:T|$)/.exec(value);
  return compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : value.slice(0, 10).replaceAll("/", "-");
};

export async function POST(request: Request) {
  let input: Rpc;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fault({}, -32600, "Invalid Request");
    input = parsed as Rpc;
  } catch { return fault({}, -32700, "Parse error"); }
  const method = typeof input.method === "string" ? input.method : "";
  if (!method) return fault(input, -32600, "Invalid Request");
  const params = Array.isArray(input.params) ? input.params : [];
  if (method === "liss.hello") return rpc(input, { ProtocolVersion: "2.0", ServerName: "Synchron LISS Receiver", SIS: "Synchron", LissVersion: 10000 });
  const auth = obj(params[0]);
  const schoolOk = equal(auth.School, process.env.LISS_SCHOOL_CODE ?? process.env.LISS_SCHOOL);
  const userOk = equal(auth.UserName, process.env.LISS_USERNAME);
  const passwordOk = equal(auth.Password, process.env.LISS_PASSWORD);
  const authenticated = schoolOk && userOk && passwordOk;
  auth.Password = undefined;
  auth.UserName = undefined;
  auth.School = undefined;
  params[0] = undefined;
  if (!authenticated) return fault(input, -32001, "Authentication failed");
  const reads = new Set(["liss.getTeachers", "liss.getRooms", "liss.getStudents", "liss.getClasses", "liss.getTimetableStructures"]);
  if (reads.has(method)) return rpc(input, []);
  const publishes = new Set(["liss.publishTeachers", "liss.publishStudents", "liss.publishClassMemberships", "liss.publishClasses", "liss.publishTimetable", "liss.publishDailyData", "liss.publishBellTimes", "liss.publishCalendar"]);
  if (!publishes.has(method)) return fault(input, -32601, "Method not found");
  const list = params.find((p, index) => index > 0 && Array.isArray(p)) as unknown[] | undefined;
  const useless = () => fault(input, -32602, "Invalid params");
  // Nothing is touched for a call without a list, or with one that has nothing we can use in it.
  if (!list) return useless();
  const sent = list.length;
  const rows = arr(list);
  const discardPayload = () => { list.length = 0; rows.length = 0; params.length = 0; input.params = undefined; };
  try {
    const db = await getDb();
    switch (method) {
      case "liss.publishTeachers": {
        const values = once(rows.map((r) => ({ teacherId: str(r, "TeacherId"), code: str(r, "TeacherCode", "Code"), displayName: str(r, "DisplayName") || [str(r, "Title"), str(r, "Surname")].filter(Boolean).join(" ") || str(r, "TeacherCode", "Code") })).filter((r) => r.teacherId), (r) => r.teacherId);
        discardPayload();
        if (sent && !values.length) return useless();
        await db.transaction(async (tx) => {
          for (const batch of chunks(values)) await tx.insert(teacher).values(batch).onConflictDoUpdate({ target: teacher.teacherId, set: { code: incoming(teacher.code), displayName: incoming(teacher.displayName) } });
        });
        return rpc(input, "");
      }
      case "liss.publishStudents": {
        const salt = process.env.LISS_HASH_SALT;
        if (!salt) return fault(input, -32603, "Server configuration error", 500);
        const values = once(rows.filter((r) => str(r, "StudentId", "StudentCode") && str(r, "Email").trim()).map((r) => ({ studentIdHash: hash(salt, str(r, "StudentId", "StudentCode")), emailHash: hash(salt, str(r, "Email").trim().toLowerCase()) })), (r) => r.studentIdHash);
        discardPayload();
        if (sent && !values.length) return useless();
        await db.transaction(async (tx) => {
          for (const batch of chunks(values)) await tx.insert(studentIdentity).values(batch).onConflictDoUpdate({ target: studentIdentity.studentIdHash, set: { emailHash: incoming(studentIdentity.emailHash) } });
        });
        return rpc(input, "");
      }
      case "liss.publishClassMemberships": {
        const salt = process.env.LISS_HASH_SALT;
        if (!salt) return fault(input, -32603, "Server configuration error", 500);
        const today = sydneyTime().date;
        const everything = rows.filter((r) => str(r, "StudentId", "StudentCode") && str(r, "ClassCode")).map((r) => ({ studentIdHash: hash(salt, str(r, "StudentId", "StudentCode")), classCode: str(r, "ClassCode"), ends: dateKey(field(r, "EndDate")) }));
        discardPayload();
        if (sent && !everything.length) return useless();
        const students = [...new Set(everything.map((r) => r.studentIdHash))];
        const values = once(everything.filter((r) => !isDate(r.ends) || r.ends >= today).map(({ studentIdHash, classCode }) => ({ studentIdHash, classCode })), (r) => `${r.studentIdHash} ${r.classCode}`);
        // Each student who's mentioned has exactly the classes sent for them, so leaving one is noticed. Anyone not mentioned is left as
        // they were, in case a provider sends one year group at a time.
        await db.transaction(async (tx) => {
          for (const batch of chunks(students)) await tx.delete(classMembership).where(inArray(classMembership.studentIdHash, batch));
          for (const batch of chunks(values)) await tx.insert(classMembership).values(batch).onConflictDoNothing();
        });
        return rpc(input, "");
      }
      case "liss.publishClasses": {
        const values = once(rows.filter((r) => str(r, "ClassCode")).map((r) => ({ classCode: str(r, "ClassCode"), className: str(r, "ClassName", "CourseName", "SubjectName"), subjectCode: str(r, "SubjectCode", "CourseCode") })), (r) => r.classCode);
        discardPayload();
        if (sent && !values.length) return useless();
        await db.transaction(async (tx) => {
          for (const batch of chunks(values)) await tx.insert(lissClass).values(batch).onConflictDoUpdate({ target: lissClass.classCode, set: { className: incoming(lissClass.className), subjectCode: incoming(lissClass.subjectCode) } });
        });
        return rpc(input, "");
      }
      case "liss.publishTimetable": {
        const values = once(
          rows
            .map((r) => ({ classCode: str(r, "ClassCode"), day: Number(field(r, "DayNumber", "Day")), period: str(r, "Period"), startTime: asText(field(r, "StartTime")), endTime: asText(field(r, "EndTime")), room: asText(field(r, "Room", "RoomCode", "RoomId")), teacherId: asText(field(r, "TeacherId")) }))
            .filter((r) => r.classCode && r.period && Number.isInteger(r.day) && r.day > 0 && r.day <= 100),
          (r) => JSON.stringify([r.classCode, r.day, r.period]),
          // Two teachers for one lesson come as two rows. Keep both, in the order they were sent.
          (first, next) => ({ ...first, room: first.room ?? next.room, teacherId: [...new Set([first.teacherId, next.teacherId].flatMap((id) => id?.split(",") ?? []))].join(",") || null }),
        );
        discardPayload();
        // LISS sends the whole cycle each time, and this replaces what's there. No school has an empty one, so that's taken as a mistake.
        if (!values.length) return useless();
        await db.transaction(async (tx) => {
          await tx.delete(timetableLesson);
          for (const batch of chunks(values)) await tx.insert(timetableLesson).values(batch);
        });
        return rpc(input, "");
      }
      case "liss.publishDailyData": {
        const startDate = dateKey(params[1]);
        const endDate = dateKey(params[2]);
        const values = once(
          rows.map((r) => ({ date: dateKey(field(r, "Date")), period: str(r, "Period"), classCode: str(r, "ClassCode"), room: asText(str(r, "Room", "Rooms", "RoomCode").split(",")[0]), teacherId: asText(str(r, "TeacherId", "TeacherIds", "TeacherCodes").split(",")[0]), replacing: asText(field(r, "Replacing")) })).filter((r) => isDate(r.date) && r.period && r.classCode),
          (r) => JSON.stringify([r.date, r.period, r.classCode]),
        );
        discardPayload();
        // The dates say what's being replaced, so without two real ones nothing is. No changes at all on a date is normal.
        if (!isDate(startDate) || !isDate(endDate) || endDate < startDate || (sent && !values.length)) return useless();
        await db.transaction(async (tx) => {
          await tx.delete(dailyVariation).where(and(gte(dailyVariation.date, startDate), lte(dailyVariation.date, endDate)));
          for (const batch of chunks(values)) await tx.insert(dailyVariation).values(batch).onConflictDoUpdate({ target: [dailyVariation.date, dailyVariation.period, dailyVariation.classCode], set: { room: incoming(dailyVariation.room), teacherId: incoming(dailyVariation.teacherId), replacing: incoming(dailyVariation.replacing) } });
        });
        return rpc(input, "");
      }
      case "liss.publishBellTimes": {
        const values = rows.filter((r) => str(r, "Period")).map((r, i) => ({ id: `${str(r, "TtStructure")}:${str(r, "DayNumber", "DayName")}:${str(r, "Period")}:${i}`, data: r }));
        discardPayload();
        if (!values.length) return useless();
        await db.transaction(async (tx) => {
          await tx.delete(lissBellTime);
          for (const batch of chunks(values)) await tx.insert(lissBellTime).values(batch);
        });
        return rpc(input, "");
      }
      case "liss.publishCalendar": {
        const values = once(rows.map((r) => ({ id: dateKey(field(r, "Date")), data: r })).filter((r) => isDate(r.id)), (r) => r.id);
        discardPayload();
        if (sent && !values.length) return useless();
        await db.transaction(async (tx) => {
          for (const batch of chunks(values)) await tx.insert(lissCalendar).values(batch).onConflictDoUpdate({ target: lissCalendar.id, set: { data: incoming(lissCalendar.data) } });
        });
        return rpc(input, "");
      }
      default: return fault(input, -32601, "Method not found");
    }
  } catch (error) {
    // The log cuts errors down to a code and a place, so nothing that was sent ends up in it.
    log.error("liss.publish", error, { method });
    return fault(input, -32603, "Internal error", 500);
  }
}

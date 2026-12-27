import { createHmac, timingSafeEqual } from "node:crypto";
import { and, gte, lte } from "drizzle-orm";
import { getDb } from "@/server/db";
import { classMembership, dailyVariation, lissBellTime, lissCalendar, lissClass, studentIdentity, teacher, timetableLesson } from "@/server/db/schema";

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
const upsert = async <T extends Record<string, unknown>>(db: Awaited<ReturnType<typeof getDb>>, table: any, values: T[], targets: string[], set: Record<string, unknown>) => {
  for (const batch of chunks(values)) if (batch.length) await db.insert(table).values(batch as any).onConflictDoUpdate({ target: targets.map((key) => table[key]), set });
};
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
  if (method === "liss.hello") return rpc(input, { SIS: "Synchron", LissVersion: 10000 });
  const auth = obj(params[0]);
  const schoolOk = equal(auth.School, process.env.LISS_SCHOOL);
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
  const db = await getDb();
  const rows = arr(params.find((p, index) => index > 0 && Array.isArray(p)));
  const discardPayload = () => { rows.length = 0; params.length = 0; input.params = undefined; };
  try {
    switch (method) {
      case "liss.publishTeachers": {
        const values = rows.map((r) => ({ teacherId: str(r, "TeacherId"), code: str(r, "TeacherCode", "Code"), displayName: [str(r, "Title"), str(r, "Surname")].filter(Boolean).join(" ") || str(r, "TeacherCode", "Code") })).filter((r) => r.teacherId);
        discardPayload();
        await upsert(db, teacher, values, ["teacherId"], { code: teacher.code, displayName: teacher.displayName }); return rpc(input, "");
      }
      case "liss.publishStudents": {
        const salt = process.env.LISS_HASH_SALT;
        if (!salt) return fault(input, -32603, "Server configuration error", 500);
        const values = rows.filter((r) => str(r, "StudentId") && str(r, "Email").trim()).map((r) => ({ studentIdHash: hash(salt, str(r, "StudentId")), emailHash: hash(salt, str(r, "Email").trim().toLowerCase()) }));
        discardPayload();
        await upsert(db, studentIdentity, values, ["studentIdHash"], { emailHash: studentIdentity.emailHash }); return rpc(input, "");
      }
      case "liss.publishClassMemberships": {
        const salt = process.env.LISS_HASH_SALT;
        if (!salt) return fault(input, -32603, "Server configuration error", 500);
        const values = rows.filter((r) => str(r, "StudentId") && str(r, "ClassCode")).map((r) => ({ studentIdHash: hash(salt, str(r, "StudentId")), classCode: str(r, "ClassCode") }));
        discardPayload();
        for (const batch of chunks(values)) if (batch.length) await db.insert(classMembership).values(batch).onConflictDoNothing({ target: [classMembership.studentIdHash, classMembership.classCode] });
        return rpc(input, "");
      }
      case "liss.publishClasses": {
        const values = rows.filter((r) => str(r, "ClassCode")).map((r) => ({ classCode: str(r, "ClassCode"), className: str(r, "ClassName", "CourseName"), subjectCode: str(r, "SubjectCode", "CourseCode") }));
        discardPayload();
        await upsert(db, lissClass, values, ["classCode"], { className: lissClass.className, subjectCode: lissClass.subjectCode }); return rpc(input, "");
      }
      case "liss.publishTimetable": {
        const tt = arr(params[1]);
        const values = tt.filter((r) => str(r, "ClassCode") && str(r, "Period") && Number(field(r, "DayNumber", "Day")) > 0).map((r) => ({ classCode: str(r, "ClassCode"), day: Number(field(r, "DayNumber", "Day")), period: str(r, "Period"), startTime: asText(field(r, "StartTime")), endTime: asText(field(r, "EndTime")), room: asText(field(r, "Room", "RoomCode", "RoomId")), teacherId: asText(field(r, "TeacherId")) }));
        discardPayload();
        // LISS sends the complete cyclical timetable on each call. Remove lessons that the new snapshot omits.
        await db.delete(timetableLesson);
        await upsert(db, timetableLesson, values, ["classCode", "day", "period"], { startTime: timetableLesson.startTime, endTime: timetableLesson.endTime, room: timetableLesson.room, teacherId: timetableLesson.teacherId }); return rpc(input, "");
      }
      case "liss.publishDailyData": {
        const startDate = dateKey(params[1]);
        const endDate = dateKey(params[2]);
        const values = rows.filter((r) => str(r, "Date") && str(r, "Period") && str(r, "ClassCode")).map((r) => ({ date: dateKey(field(r, "Date")), period: str(r, "Period"), classCode: str(r, "ClassCode"), room: asText(str(r, "Room", "Rooms", "RoomCode").split(",")[0]), teacherId: asText(str(r, "TeacherId", "TeacherIds", "TeacherCodes").split(",")[0]), replacing: asText(field(r, "Replacing")) }));
        discardPayload();
        // The date window is authoritative, so omitted lessons in that window are deleted.
        if (startDate && endDate) await db.delete(dailyVariation).where(and(gte(dailyVariation.date, startDate), lte(dailyVariation.date, endDate)));
        await upsert(db, dailyVariation, values, ["date", "period", "classCode"], { room: dailyVariation.room, teacherId: dailyVariation.teacherId, replacing: dailyVariation.replacing }); return rpc(input, "");
      }
      case "liss.publishBellTimes": {
        const values = rows.map((r, i) => ({ id: `${str(r, "TtStructure")}:${str(r, "DayNumber", "DayName")}:${str(r, "Period")}:${i}`, data: r }));
        discardPayload();
        await db.delete(lissBellTime);
        if (values.length) await db.insert(lissBellTime).values(values);
        return rpc(input, "");
      }
      case "liss.publishCalendar": {
        const values = rows.map((r) => ({ id: dateKey(field(r, "Date")), data: r })).filter((r) => r.id);
        discardPayload();
        await upsert(db, lissCalendar, values, ["id"], { data: lissCalendar.data }); return rpc(input, "");
      }
      default: return fault(input, -32601, "Method not found");
    }
  } catch {
    return fault(input, -32603, "Internal error", 500);
  }
}

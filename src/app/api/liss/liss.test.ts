import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as readTimetable } from "@/app/api/timetable/route";
import { getDb } from "@/server/db";
import { classMembership, dailyVariation, lissBellTime, lissCalendar, lissClass, studentIdentity, teacher, timetableLesson } from "@/server/db/schema";
import { call, person, withDatabase } from "@/test/server";
import { POST } from "./route";

/** What a timetabling system sends, in the shapes at https://liss.net.au/docs/api. Everyone here is made up. */

withDatabase();

const auth = () => ({ School: "test-school", UserName: "provider", Password: "a-test-password", LissVersion: 10002, UserAgent: "Edval" });
beforeEach(() => {
  for (const [name, value] of Object.entries({ LISS_SCHOOL: "test-school", LISS_USERNAME: "provider", LISS_PASSWORD: "a-test-password", LISS_HASH_SALT: "a-salt-that-is-only-for-tests-0123456789" })) vi.stubEnv(name, value);
});
afterEach(() => vi.unstubAllEnvs());

type Reply = { result?: unknown; error?: { code: number; message: string }; id: unknown };
const send = async (method: string, ...params: unknown[]): Promise<Reply> =>
  (await POST(new Request("http://localhost/api/liss", { method: "POST", body: JSON.stringify({ method, params, id: 7 }) }))).json();
const publish = async (what: string, ...params: unknown[]) => expect(await send(`liss.publish${what}`, auth(), ...params)).toEqual({ result: "", id: 7 });
const refused = async (what: string, ...params: unknown[]) => expect((await send(`liss.publish${what}`, auth(), ...params)).error?.code, JSON.stringify(params)).toBe(-32602);

const NOW = "20270201T00:00:00";
const lesson = (day: unknown, period: string, code = "9MAT 3", more = {}) => ({ DayNumber: day, Period: period, ClassCode: code, TeacherId: "T1", RoomCode: "204", ...more });
const lessons = async () => (await (await getDb()).select().from(timetableLesson)).map((l) => `${l.day} ${l.period} ${l.classCode} ${l.room} ${l.teacherId}`).sort();

describe("who can publish", () => {
  it("answers hello to anyone, and nothing else without the password", async () => {
    expect(await send("liss.hello")).toMatchObject({ result: { SIS: "Synchron", LissVersion: 10000 } });
    for (const wrong of [{ Password: "x" }, { UserName: "x" }, { School: "x" }, { Password: undefined }]) {
      expect((await send("liss.publishTimetable", { ...auth(), ...wrong }, [lesson(1, "1")], 2027)).error?.code).toBe(-32001);
    }
    expect(await lessons()).toEqual([]);
  });
  it("lets nobody in when the credentials aren't set", async () => {
    vi.stubEnv("LISS_PASSWORD", "");
    expect((await send("liss.publishTimetable", { ...auth(), Password: "" }, [lesson(1, "1")], 2027)).error?.code).toBe(-32001);
  });
  it("turns away what it doesn't understand", async () => {
    expect((await send("liss.nothing", auth())).error?.code).toBe(-32601);
    expect((await (await POST(new Request("http://localhost/api/liss", { method: "POST", body: "{" }))).json()).error.code).toBe(-32700);
  });
});

describe("the timetable", () => {
  it("is replaced by each snapshot, however big", async () => {
    await publish("Timetable", [lesson(1, "1"), lesson(6, "2")], 2027);
    await publish("Timetable", [lesson(1, "1", "9MAT 3", { RoomCode: "205" })], 2027);
    expect(await lessons()).toEqual(["1 1 9MAT 3 205 T1"]);
    await publish("Timetable", Array.from({ length: 1234 }, (_, i) => lesson((i % 10) + 1, "1", `C${i}`)), 2027);
    expect(await lessons()).toHaveLength(1234);
  });
  it("keeps both teachers of one lesson, which come as two rows", async () => {
    await publish("Timetable", [lesson(1, "1"), lesson(1, "1", "9MAT 3", { TeacherId: "T2", RoomCode: "205" }), lesson(1, "1"), lesson(2, "1")], 2027);
    expect(await lessons()).toEqual(["1 1 9MAT 3 204 T1,T2", "2 1 9MAT 3 204 T1"]);
  });
  it("is still there after a push that makes no sense, or fails halfway", async () => {
    await publish("Timetable", [lesson(1, "1")], 2027);
    for (const bad of [null, "oops", { a: 1 }, [], [null, 5], [{ nothing: "useful" }], [lesson(99_999_999_999, "1")], [lesson(1.5, "1")], [lesson("Monday", "1")]]) await refused("Timetable", bad, 2027);
    // Postgres won't take a NUL, so this one gets as far as the second batch of rows before it fails.
    const failing = [...Array.from({ length: 600 }, (_, i) => lesson(1, "1", `C${i}`)), lesson(2, "\u0000")];
    expect((await send("liss.publishTimetable", auth(), failing, 2027)).error?.code).toBe(-32603);
    expect(await lessons()).toEqual(["1 1 9MAT 3 204 T1"]);
  });
});

describe("everything else", () => {
  it("is updated when it's sent again", async () => {
    const db = await getDb();
    const t = (Surname: string) => ({ TeacherId: "T1", TeacherCode: "ASH", Title: "Ms", Surname });
    await publish("Teachers", NOW, [t("Ashby")]);
    await publish("Teachers", NOW, [t("Ashby"), t("Quill")]);
    expect(await db.select().from(teacher)).toEqual([{ teacherId: "T1", code: "ASH", displayName: "Ms Quill" }]);

    for (const CourseName of ["9 Maths", "9 Mathematics"]) await publish("Classes", 2027, [{ ClassCode: "9MAT 3", CourseName }]);
    expect((await db.select().from(lissClass)).map((c) => c.className)).toEqual(["9 Mathematics"]);

    for (const Email of ["old@example.test", "new@example.test"]) await publish("Students", NOW, [{ StudentId: "S1", Email }, { StudentId: "S1", Email }]);
    await publish("Students", NOW, [{ StudentId: "S2", Email: "new@example.test" }]);
    expect(new Set((await db.select().from(studentIdentity)).map((s) => s.emailHash)).size).toBe(1);

    for (const DayNumber of [1, 8]) await publish("Calendar", [{ Date: "20270203T00:00:00", DayName: "WedB", DayNumber }]);
    expect((await db.select().from(lissCalendar)).map((c) => c.data)).toMatchObject([{ DayNumber: 8 }]);
  });

  it("replaces bell times, and daily changes only between the dates sent", async () => {
    const db = await getDb();
    const bell = (Period: string) => ({ DayNumber: 1, DayName: "MonA", Period, StartTime: "8:55", EndTime: "9:55", Type: "T" });
    await publish("BellTimes", "", [bell("1"), bell("2")]);
    await publish("BellTimes", "", [bell("1")]);
    for (const bad of [null, [], [{ x: 1 }]]) await refused("BellTimes", "", bad);
    expect(await db.select().from(lissBellTime)).toHaveLength(1);

    const [third, fourth] = ["20270203T00:00:00", "20270204T00:00:00"];
    const daily = (Date: string, Rooms: string) => ({ Date, Period: "1", ClassCode: "9MAT 3", TeacherIds: "T1,T2", Rooms });
    const rooms = async () => (await db.select().from(dailyVariation)).map((d) => `${d.date} ${d.room}`).sort();
    await publish("DailyData", third, fourth, [daily(third, "301"), daily(fourth, "302")]);
    await publish("DailyData", fourth, fourth, [daily(fourth, "303"), daily(fourth, "303")]);
    expect(await rooms()).toEqual(["2027-02-03 301", "2027-02-04 303"]);
    await refused("DailyData", "soon", "later", [daily(third, "1")]);
    await refused("DailyData", fourth, third, [daily(third, "1")]);
    await refused("DailyData", third, fourth, [{ Date: "whenever" }]);
    expect(await rooms()).toHaveLength(2);
    await publish("DailyData", fourth, fourth, []); // nothing on that day any more
    expect(await rooms()).toEqual(["2027-02-03 301"]);
  });

  it("notices when a student leaves a class, and leaves everyone else alone", async () => {
    const db = await getDb();
    const classes = async () => (await db.select().from(classMembership)).map((m) => m.classCode).sort();
    const is = (StudentId: string, ClassCode: string, more = {}) => ({ StudentId, ClassCode, ...more });
    await publish("ClassMemberships", [is("S1", "9MAT 3"), is("S1", "9ENG 1"), is("S1", "9ENG 1"), is("S2", "9SCI 2")], NOW);
    await publish("ClassMemberships", [is("S1", "9MAT 4"), is("S1", "9ENG 1")], NOW);
    expect(await classes()).toEqual(["9ENG 1", "9MAT 4", "9SCI 2"]);
    await publish("ClassMemberships", [is("S1", "9MAT 4"), is("S1", "9ENG 1", { EndDate: "20200614T23:59:00" })], NOW);
    expect(await classes()).toEqual(["9MAT 4", "9SCI 2"]);
    for (const bad of [null, [{ StudentId: "S1" }]]) await refused("ClassMemberships", bad, NOW);
    expect(await classes()).toEqual(["9MAT 4", "9SCI 2"]);
  });
});

describe("students", () => {
  it("are kept only as hashes, and get their own classes back", async () => {
    const mine = await person({ email: "ada@example.test" });
    const other = await person({ email: "someone@example.test" });
    await publish("Students", NOW, [{ StudentId: "S-ADA", FirstName: "Ada", Surname: "Vale", Email: " Ada@Example.test " }, { StudentId: "S-OTHER", FirstName: "Sam", Surname: "Orr", Email: "unrelated@example.test" }]);
    await publish("ClassMemberships", [{ StudentId: "S-ADA", ClassCode: "9MAT 3" }, { StudentId: "S-OTHER", ClassCode: "9ENG 1" }], NOW);
    await publish("Classes", 2027, [{ ClassCode: "9MAT 3", CourseName: "9 Mathematics" }]);
    await publish("Teachers", NOW, [{ TeacherId: "T1", TeacherCode: "ASH", Title: "Ms", Surname: "Ashby" }]);
    await publish("Timetable", [lesson(1, "1"), lesson(6, "2"), lesson(1, "2", "9ENG 1")], 2027);

    const db = await getDb();
    const stored = JSON.stringify([await db.select().from(studentIdentity), await db.select().from(classMembership)]);
    for (const secret of ["S-ADA", "S-OTHER", "Ada", "Vale", "example.test"]) expect(stored).not.toContain(secret);

    const { timetable } = (await call(readTimetable, { cookie: mine.cookie })).json;
    expect(timetable.lessons).toMatchObject([
      { week: "A", weekday: 1, slotId: "1", teacher: "Ms Ashby", room: "204" },
      { week: "B", weekday: 1, slotId: "2", teacher: "Ms Ashby", room: "204" },
    ]);
    expect((await call(readTimetable, { cookie: other.cookie })).json).toEqual({ timetable: null });
    expect((await call(readTimetable, {})).status).toBe(401);
  });

  it("see a one-day change on that day only", async () => {
    const { cookie } = await person({ email: "ada@example.test" });
    await publish("Students", NOW, [{ StudentId: "S1", Email: "ada@example.test" }]);
    await publish("ClassMemberships", [{ StudentId: "S1", ClassCode: "9MAT 3" }], NOW);
    await publish("Timetable", [lesson(3, "1"), lesson(7, "1"), lesson(8, "1")], 2027);
    const day = "20270203T00:00:00"; // a Wednesday in a B week: day 8
    await publish("DailyData", day, day, [{ Date: day, Period: "1", ClassCode: "9MAT 3", TeacherIds: "T1", Rooms: "999" }]);
    const rooms = async () => (await call(readTimetable, { cookie, path: "/api/timetable?date=2027-02-03" })).json.timetable.lessons.map((l: { week: string; weekday: number; room: string }) => `${l.week}${l.weekday} ${l.room}`).sort();
    expect(await rooms()).toEqual(["A3 204", "B2 204", "B3 999"]);
    // The provider's own calendar has the last word on which day of the cycle it is.
    await publish("Calendar", [{ Date: day, DayName: "TueB", DayNumber: 7 }]);
    expect(await rooms()).toEqual(["A3 204", "B2 999", "B3 204"]);
  });
});

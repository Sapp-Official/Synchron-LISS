import { existsSync } from "node:fs";

if (!process.env.VERCEL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const endpoint = process.env.LISS_TEST_URL ?? "http://localhost:3000/api/liss";
// This replaces the timetable, bell times and daily changes on whatever it's pointed at, so never point it at a real school.
const auth = {
  School: process.env.LISS_SCHOOL,
  UserName: process.env.LISS_USERNAME,
  Password: process.env.LISS_PASSWORD,
  LissVersion: 10002,
  UserAgent: "test client",
};
if (!auth.School || !auth.UserName || !auth.Password || !process.env.LISS_HASH_SALT) throw new Error("Set LISS_SCHOOL, LISS_USERNAME, LISS_PASSWORD, and LISS_HASH_SALT in .env.local before running this script.");

const providers = [
  { name: "Atlantis Timetabling", jsonrpc: "2.0", teacher: { TeacherId: "T_TEST", TeacherCode: "TEST", Title: "Ms", Surname: "Example", Email: "discard@example.test" }, student: { StudentId: "S_TEST", FirstName: "Discard", Surname: "This", Email: " student@example.test " }, lesson: { DayNumber: 1, Period: "1", ClassCode: "9ENG1", TeacherId: "T_TEST", RoomCode: "A1" }, daily: { Date: "20270115T00:00:00", Period: "1", ClassCode: "9ENG1", TeacherIds: "T_TEST", Rooms: "A2", Replacing: "T_ALT" } },
  { name: "Edval", teacher: { TeacherId: "T_TEST", Code: "TEST", Title: "Ms", Surname: "Example", Email: "discard@example.test" }, student: { StudentId: "S_TEST", FirstName: "Discard", Surname: "This", Email: "student@example.test" }, lesson: { DayNumber: 1, Period: "1", ClassCode: "9ENG1", TeacherId: "T_TEST", RoomId: "A1" }, daily: { Date: "20270115T00:00:00", Period: "1", ClassCode: "9ENG1", TeacherIds: "T_TEST", Rooms: "A2", Replacing: "T_ALT" } },
];

let id = 1;
async function call(method: string, params: unknown[], withJsonRpc: boolean) {
  const request = { ...(withJsonRpc ? { jsonrpc: "2.0" } : {}), method, params, id: id++ };
  const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request) });
  const body = await response.json();
  if (!response.ok || body.id !== request.id || body.error) throw new Error(`${method} failed (${response.status}): ${JSON.stringify(body)}`);
  console.log(`${method}: ok`);
}

const main = async () => {
  for (const provider of providers) {
    console.log(`\n${provider.name}`);
    await call("liss.hello", [], Boolean(provider.jsonrpc));
    await call("liss.publishTeachers", [auth, "20270101T00:00:00", [provider.teacher]], Boolean(provider.jsonrpc));
    await call("liss.publishStudents", [auth, "20270101T00:00:00", [provider.student]], Boolean(provider.jsonrpc));
    await call("liss.publishClassMemberships", [auth, [{ StudentId: "S_TEST", ClassCode: "9ENG1" }], "20270101T00:00:00"], Boolean(provider.jsonrpc));
    await call("liss.publishClasses", [auth, 2027, [{ ClassCode: "9ENG1", CourseName: "9 English" }]], Boolean(provider.jsonrpc));
    await call("liss.publishBellTimes", [auth, "", [{ DayNumber: 1, DayName: "MonA", Period: "1", StartTime: "8:55", EndTime: "9:55", Type: "T" }]], Boolean(provider.jsonrpc));
    await call("liss.publishCalendar", [auth, [{ Date: "20270203T00:00:00", DayName: "WedB", DayNumber: 8 }]], Boolean(provider.jsonrpc));
    await call("liss.publishTimetable", [auth, [provider.lesson], 2027], Boolean(provider.jsonrpc));
    await call("liss.publishDailyData", [auth, "20270115T00:00:00", "20270115T00:00:00", [provider.daily]], Boolean(provider.jsonrpc));
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

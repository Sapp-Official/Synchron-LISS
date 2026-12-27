import { existsSync } from "node:fs";

// Local runs load the same file as `next dev`; Vercel injects these values into its environment.
if (!process.env.VERCEL) {
  for (const file of [".env.local", ".env.production.local", ".env"]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

const endpoint = process.env.LISS_TARGET_URL ?? "http://localhost:3000/api/liss";
const school = process.env.LISS_SCHOOL_CODE ?? process.env.LISS_SCHOOL;
const username = process.env.LISS_USERNAME;
const password = process.env.LISS_PASSWORD;
if (!school || !username || !password) {
  throw new Error("Set LISS_SCHOOL_CODE (or LISS_SCHOOL), LISS_USERNAME and LISS_PASSWORD in .env.local.");
}

const auth = { School: school, UserName: username, Password: password, LissVersion: 10002, UserAgent: "SynchronMockAtlantisSeeder" };
let nextId = 1;

async function call(method: string, params: unknown[]) {
  console.log(`→ ${method}`);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method, params, id: nextId++ }),
  });
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`${method} returned non-JSON (HTTP ${response.status}).`);
  }
  console.log(`← HTTP ${response.status} ${JSON.stringify(body)}`);
  if (!response.ok) throw new Error(`${method} failed with HTTP ${response.status}.`);
  if (!body || typeof body !== "object" || "error" in body) {
    throw new Error(`${method} returned a JSON-RPC error.`);
  }
  return body as { result?: unknown };
}

const students = [
  ["S1001", "Taylor", "Morgan", 10], ["S1002", "Avery", "Chen", 10], ["S1003", "Jordan", "Patel", 10],
  ["S1004", "Riley", "Nguyen", 10], ["S1005", "Casey", "Wilson", 10], ["S1006", "Alex", "Brown", 7],
  ["S1007", "Sam", "Davis", 7], ["S1008", "Jamie", "Singh", 8], ["S1009", "Quinn", "Taylor", 8],
  ["S1010", "Robin", "Martin", 9], ["S1011", "Drew", "Lee", 9], ["S1012", "Cameron", "Clark", 11],
  ["S1013", "Emerson", "Hall", 11], ["S1014", "Finley", "Young", 12], ["S1015", "Reese", "King", 12],
] as const;

const subjects = [
  ["10MAT1", "Mathematics", "T-MAT", "C12"], ["10ENG2", "English", "T-ENG", "A04"],
  ["10SCI1", "Science", "T-SCI", "LAB2"], ["10HIS3", "History", "T-HIS", "B07"],
  ["10PDH1", "PDHPE", "T-PDH", "GYM"], ["7MAT1", "Mathematics", "T-MAT", "C10"],
  ["7ENG1", "English", "T-ENG", "A03"], ["8MAT1", "Mathematics", "T-MAT", "C11"],
  ["8SCI1", "Science", "T-SCI", "LAB1"], ["9ENG2", "English", "T-ENG", "A05"],
  ["9HIS1", "History", "T-HIS", "B08"], ["11MAT1", "Mathematics", "T-MAT", "C14"],
  ["11ENG1", "English", "T-ENG", "A06"], ["12MAT1", "Mathematics", "T-MAT", "C15"],
  ["12SCI1", "Science", "T-SCI", "LAB3"],
] as const;

const classByYear: Record<number, string[]> = {
  7: ["7MAT1", "7ENG1"], 8: ["8MAT1", "8SCI1"], 9: ["9ENG2", "9HIS1"],
  10: ["10MAT1", "10ENG2", "10SCI1", "10HIS3", "10PDH1"],
  11: ["11MAT1", "11ENG1"], 12: ["12MAT1", "12SCI1"],
};

const periodTimes = [
  ["08:55", "09:55"], ["10:00", "11:00"], ["11:20", "12:20"], ["13:25", "14:15"], ["14:25", "15:15"],
] as const;
const bellRows = Array.from({ length: 10 }, (_, dayIndex) => periodTimes.map(([StartTime, EndTime], periodIndex) => ({
  DayNumber: dayIndex + 1,
  DayName: `${["Mon", "Tue", "Wed", "Thu", "Fri"][dayIndex % 5]}${dayIndex < 5 ? "A" : "B"}`,
  Period: String(periodIndex + 1),
  StartTime,
  EndTime,
  Type: "T",
}))).flat();
const timetable = Array.from({ length: 10 }, (_, dayIndex) => subjects.map(([ClassCode, , TeacherCode, RoomCode]) => {
  const year = Number(ClassCode.match(/^\d+/)?.[0]);
  const periodIndex = classByYear[year].indexOf(ClassCode);
  return {
    DayNumber: dayIndex + 1,
    Period: String(periodIndex + 1),
    ClassCode,
    TeacherId: TeacherCode,
    TeacherCode,
    RoomCode,
    StartTime: periodTimes[periodIndex][0],
    EndTime: periodTimes[periodIndex][1],
  };
})).flat();

const todaySydney = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());

async function seed() {
  console.log(`Seeding ${endpoint}`);
  const hello = await call("liss.hello", [auth]);
  const helloResult = hello.result && typeof hello.result === "object" ? hello.result as Record<string, unknown> : {};
  const protocolHandshake = helloResult.ProtocolVersion === "2.0";
  const legacyHandshake = helloResult.SIS === "Synchron" && helloResult.LissVersion === 10000;
  if (!protocolHandshake && !legacyHandshake) throw new Error("liss.hello returned an unrecognised handshake; stopping before publishing data.");

  const dateStamp = `${todaySydney().replaceAll("-", "")}T00:00:00`;
  await call("liss.publishStudents", [auth, dateStamp, students.map(([StudentCode, FirstName, Surname, YearGroup]) => ({
    StudentCode, StudentId: StudentCode,
    Email: StudentCode === "S1001" ? "test.student@education.nsw.gov.au" : `mock.${StudentCode.toLowerCase()}@education.nsw.gov.au`,
    FirstName, Surname, YearGroup,
  }))]);

  await call("liss.publishClasses", [auth, new Date().getFullYear(), subjects.map(([ClassCode, SubjectName]) => ({
    ClassCode, SubjectName, CourseName: SubjectName, ClassName: SubjectName,
  }))]);

  const memberships = students.flatMap(([StudentCode, , , year]) => (classByYear[year] ?? []).map((ClassCode) => ({ StudentCode, StudentId: StudentCode, ClassCode })));
  await call("liss.publishClassMemberships", [auth, memberships, dateStamp]);

  await call("liss.publishBellTimes", [auth, "", bellRows]);

  await call("liss.publishTimetable", [auth, timetable, new Date().getFullYear()]);

  const date = todaySydney();
  await call("liss.publishDailyData", [auth, `${date}T00:00:00`, `${date}T23:59:59`, [
    { Date: `${date}T00:00:00`, Period: "1", ClassCode: "10MAT1", TeacherIds: "T-MAT", Rooms: "C20" },
    { Date: `${date}T00:00:00`, Period: "2", ClassCode: "10ENG2", TeacherIds: "T-ENG", Rooms: "LIB" },
    { Date: `${date}T00:00:00`, Period: "3", ClassCode: "10SCI1", TeacherIds: "T-COVER", Rooms: "LAB2", Replacing: "T-SCI" },
  ]]);
  console.log("Seed complete: handshake, 15 students, classes, memberships, 10-day bell times and timetable, and 3 daily variations.");
}

seed().catch((error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
});

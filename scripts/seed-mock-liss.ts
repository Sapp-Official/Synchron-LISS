import { existsSync } from "node:fs";

if (!process.env.VERCEL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const LISS_URL = process.env.LISS_URL!; // e.g., https://vercel.app

const AUTH = {
  School: process.env.LISS_SCHOOL || 'SGHS',
  UserName: process.env.LISS_USERNAME!,
  Password: process.env.LISS_PASSWORD!,
  LissVersion: 10002,
  UserAgent: 'AtlantisMockSeeder',
};

let rpcId = 1;

async function callLiss(method: string, params: unknown[]) {
  const res = await fetch(LISS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method, params, id: rpcId++ }),
  });

  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${method}: ${text}`);

  const data = JSON.parse(text);
  console.log(`✔ ${method}:`, JSON.stringify(data));
  if (data.error) throw new Error(`LISS fault on ${method}: ${data.error.message}`);
}

// [ClassCode, Period, Room, TeacherId]
type Lesson = [string, string, string, string];

// SGHS bell times, so the mock cycle matches the school's own day.
const PERIODS: Record<string, [string, string]> = {
  '1': ['08:55', '09:55'],
  '2': ['10:00', '11:00'],
  '3': ['11:20', '12:20'],
  '4': ['12:25', '13:25'],
  '5': ['14:20', '15:20'],
};
// Non-teaching timeslots, for bell times only.
const BREAKS: [string, string, string, string][] = [
  ['R1', '11:00', '11:20', 'L'],
  ['L1', '13:25', '13:45', 'L'],
  ['L2', '13:45', '14:05', 'L'],
  ['HR', '14:05', '14:20', 'X'],
];
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

// Week A is cycle days 1-5, week B is 6-10.
const WEEK_A: Lesson[][] = [
  [
    ['11ENG 2', '1', 'A04', 'T01'], ['11MAT 1', '2', 'C08', 'T03'],
    ['11PHY 1', '3', 'LAB2', 'T04'], ['11CHE 2', '3', 'LAB1', 'T06'],
    ['11SDD 1', '4', 'COMP1', 'T02'], ['11ART 1', '5', 'ART-R', 'T07'],
  ],
  [
    ['11MAT 1', '1', 'C08', 'T03'], ['11ENG 2', '2', 'A04', 'T01'],
    ['11CHE 2', '3', 'LAB1', 'T06'], ['11MUS 1', '4', 'MUS-A', 'T08'],
    ['11PE 1', '5', 'GYM', 'T05'],
  ],
  [
    ['11PHY 1', '1', 'LAB2', 'T04'], ['11MAT 2', '2', 'C12', 'T03'],
    ['11ENG 1', '3', 'B07', 'T01'], ['11SDD 1', '4', 'COMP1', 'T02'],
    ['11MAT 1', '5', 'C08', 'T03'],
  ],
  [
    ['11CHE 2', '1', 'LAB1', 'T06'], ['11ART 1', '2', 'ART-R', 'T07'],
    ['11ENG 2', '3', 'A04', 'T01'], ['11PE 1', '4', 'GYM', 'T05'],
    ['11PHY 1', '5', 'LAB2', 'T04'],
  ],
  [
    ['11SDD 1', '1', 'COMP1', 'T02'], ['11MAT 1', '2', 'C08', 'T03'],
    ['11MUS 1', '3', 'MUS-A', 'T08'], ['11ENG 1', '4', 'B07', 'T01'],
    ['11MAT 2', '5', 'C12', 'T03'],
  ],
];

const WEEK_B: Lesson[][] = [
  [
    ['11SDD 1', '1', 'COMP1', 'T02'], ['11MAT 1', '2', 'C08', 'T03'],
    ['11MUS 1', '3', 'MUS-A', 'T08'], ['11ENG 1', '4', 'B07', 'T01'],
    ['11MAT 2', '5', 'C12', 'T03'],
  ],
  [
    ['11PHY 1', '1', 'LAB2', 'T04'], ['11ART 1', '2', 'ART-R', 'T07'],
    ['11ENG 2', '3', 'A04', 'T01'], ['11PE 1', '4', 'GYM', 'T05'],
    ['11CHE 2', '5', 'LAB1', 'T06'],
  ],
  [
    ['11MAT 1', '1', 'C08', 'T03'], ['11ENG 1', '2', 'B07', 'T01'],
    ['11SDD 1', '3', 'COMP1', 'T02'], ['11PHY 1', '4', 'LAB2', 'T04'],
    ['11ART 1', '5', 'ART-R', 'T07'],
  ],
  [
    ['11ENG 2', '1', 'A04', 'T01'], ['11MAT 2', '2', 'C12', 'T03'],
    ['11PE 1', '3', 'GYM', 'T05'], ['11MUS 1', '4', 'MUS-A', 'T08'],
    ['11MAT 1', '5', 'C08', 'T03'],
  ],
  [
    ['11CHE 2', '1', 'LAB1', 'T06'], ['11SDD 1', '2', 'COMP1', 'T02'],
    ['11PHY 1', '3', 'LAB2', 'T04'], ['11ENG 2', '4', 'A04', 'T01'],
    ['11PE 1', '5', 'GYM', 'T05'],
  ],
];

const lessonRow = (dayNumber: number, [ClassCode, Period, RoomCode, TeacherId]: Lesson) => ({ ClassCode, DayNumber: dayNumber, Period, RoomCode, TeacherId });

const timetableRows = [...WEEK_A, ...WEEK_B].flatMap((day, index) => day.map((lesson) => lessonRow(index + 1, lesson)));

// Co-taught lessons arrive as a second row with the same class, day and period.
for (const [dayNumber, period, classCode, roomCode, teacherId] of [
  [1, '4', '11SDD 1', 'COMP1', 'T06'],  // Ms Kovacs assists Mr Okafor in SDD, Monday week A
  [8, '4', '11PHY 1', 'LAB2', 'T03'],  // Mrs Wong guest-teaches Physics, Wednesday week B
] as const) {
  timetableRows.push({ ClassCode: classCode, DayNumber: dayNumber, Period: period, RoomCode: roomCode, TeacherId: teacherId });
}

async function seed() {
  // 1. Handshake test
  await callLiss('liss.hello', []);

  // 2. Teachers across the faculty
  await callLiss('liss.publishTeachers', [
    AUTH,
    '2026-12-28T00:00:00',
    [
      { TeacherId: 'T01', TeacherCode: 'ASM', Title: 'Ms', FirstName: 'Amara', Surname: 'Singh', DisplayName: 'A Singh', Faculty: 'English' },
      { TeacherId: 'T02', TeacherCode: 'JOK', Title: 'Mr', FirstName: 'Jake', Surname: 'Okafor', DisplayName: 'J Okafor', Faculty: 'Computing' },
      { TeacherId: 'T03', TeacherCode: 'LFW', Title: 'Mrs', FirstName: 'Louise', Surname: 'Wong', DisplayName: 'L Wong', Faculty: 'Mathematics' },
      { TeacherId: 'T04', TeacherCode: 'MRA', Title: 'Dr', FirstName: 'Marcus', Surname: 'Reyes', DisplayName: 'M Reyes', Faculty: 'Science' },
      { TeacherId: 'T05', TeacherCode: 'SNT', Title: 'Mr', FirstName: 'Sam', Surname: 'Nguyen', DisplayName: 'S Nguyen', Faculty: 'PDHPE' },
      { TeacherId: 'T06', TeacherCode: 'EKO', Title: 'Ms', FirstName: 'Elena', Surname: 'Kovacs', DisplayName: 'E Kovacs', Faculty: 'Science' },
      { TeacherId: 'T07', TeacherCode: 'BRP', Title: 'Mr', FirstName: 'Ben', Surname: 'Roberts', DisplayName: 'B Roberts', Faculty: 'The Arts' },
      { TeacherId: 'T08', TeacherCode: 'CDL', Title: 'Ms', FirstName: 'Chloe', Surname: 'Dubois', DisplayName: 'C Dubois', Faculty: 'The Arts' },
    ],
  ]);

  // 3. Students (including synchron.work@gmail.com)
  await callLiss('liss.publishStudents', [
    AUTH,
    '2026-12-28T00:00:00',
    [
      {
        StudentId: '438000001',
        FirstName: 'Synchron',
        Surname: 'Dev',
        Email: 'synchron.work@gmail.com',
      },
      {
        StudentId: '438000002',
        FirstName: 'Nadisha',
        Surname: 'Widanagamage Don',
        Email: 'nadisha.widanagamagedon@education.nsw.gov.au',
      },
      {
        StudentId: '438000003',
        FirstName: 'Chloe',
        Surname: 'Tan',
        Email: 'chloe.tan99@education.nsw.gov.au',
      },
      {
        StudentId: '438000005',
        FirstName: 'Dinosaur',
        Surname: 'Test',
        Email: 'dinosaur890123@gmail.com',
      },
    ],
  ]);

  // 4. Classes across the curriculum
  await callLiss('liss.publishClasses', [
    AUTH,
    2026,
    [
      { ClassCode: '11MAT 1', CourseName: 'Mathematics Extension 1', DefaultTeacher: 'T03', Faculty: 'Mathematics', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11MAT 2', CourseName: 'Mathematics Standard', DefaultTeacher: 'T03', Faculty: 'Mathematics', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11ENG 2', CourseName: 'English Advanced', DefaultTeacher: 'T01', Faculty: 'English', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11ENG 1', CourseName: 'English Standard', DefaultTeacher: 'T01', Faculty: 'English', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11PHY 1', CourseName: 'Physics', DefaultTeacher: 'T04', Faculty: 'Science', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11CHE 2', CourseName: 'Chemistry', DefaultTeacher: 'T06', Faculty: 'Science', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11SDD 1', CourseName: 'Software Design & Development', DefaultTeacher: 'T02', Faculty: 'Computing', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11ART 1', CourseName: 'Visual Arts', DefaultTeacher: 'T07', Faculty: 'The Arts', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11MUS 1', CourseName: 'Music', DefaultTeacher: 'T08', Faculty: 'The Arts', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
      { ClassCode: '11PE 1', CourseName: 'Physical Education', DefaultTeacher: 'T05', Faculty: 'PDHPE', StartDate: '2026-01-01T00:00:00', EndDate: '2027-12-17T23:59:00' },
    ],
  ]);

  // 5. Every student gets a different load
  await callLiss('liss.publishClassMemberships', [
    AUTH,
    [
      // synchron.work@gmail.com -> the STEM-heavy load
      { StudentId: '438000001', ClassCode: '11MAT 1' },
      { StudentId: '438000001', ClassCode: '11ENG 2' },
      { StudentId: '438000001', ClassCode: '11PHY 1' },
      { StudentId: '438000001', ClassCode: '11SDD 1' },

      // Nadisha Widanagamage Don -> humanities and arts
      { StudentId: '438000002', ClassCode: '11MAT 2' },
      { StudentId: '438000002', ClassCode: '11ENG 1' },
      { StudentId: '438000002', ClassCode: '11CHE 2' },
      { StudentId: '438000002', ClassCode: '11ART 1' },

      // Chloe Tan -> sciences
      { StudentId: '438000003', ClassCode: '11MAT 1' },
      { StudentId: '438000003', ClassCode: '11CHE 2' },
      { StudentId: '438000003', ClassCode: '11SDD 1' },

      // dinosaur890123@gmail.com -> enrolled in everything, no timetable survives this
      { StudentId: '438000005', ClassCode: '11MAT 1' },
      { StudentId: '438000005', ClassCode: '11MAT 2' },
      { StudentId: '438000005', ClassCode: '11ENG 2' },
      { StudentId: '438000005', ClassCode: '11ENG 1' },
      { StudentId: '438000005', ClassCode: '11PHY 1' },
      { StudentId: '438000005', ClassCode: '11CHE 2' },
      { StudentId: '438000005', ClassCode: '11SDD 1' },
      { StudentId: '438000005', ClassCode: '11ART 1' },
      { StudentId: '438000005', ClassCode: '11MUS 1' },
      { StudentId: '438000005', ClassCode: '11PE 1' },
    ],
    '2026-12-28T00:00:00',
  ]);

  // 6. Bell times for the whole cycle (stored, not yet used by the app)
  const bellRows = Array.from({ length: 10 }, (_, i) => {
    const dayNumber = i + 1;
    const week = dayNumber <= 5 ? 'A' : 'B';
    const dayName = `${DAY_NAMES[(dayNumber - 1) % 5]}${week}`;
    return [
      ...Object.entries(PERIODS).map(([Period, [StartTime, EndTime]]) => ({
        DayNumber: dayNumber, DayName: dayName, Period, StartTime, EndTime, Type: 'T',
      })),
      ...BREAKS.map(([Period, StartTime, EndTime, Type]) => ({
        DayNumber: dayNumber, DayName: dayName, Period, StartTime, EndTime, Type,
      })),
    ];
  }).flat();
  await callLiss('liss.publishBellTimes', [AUTH, '', bellRows]);

  // 7. The coming school week, Monday 2026-12-28 to Friday 2027-01-01, is cycle week A
  await callLiss('liss.publishCalendar', [
    AUTH,
    [
      { Date: '20261228T00:00:00', DayName: 'MonA', DayNumber: 1 },
      { Date: '20261229T00:00:00', DayName: 'TueA', DayNumber: 2 },
      { Date: '20261230T00:00:00', DayName: 'WedA', DayNumber: 3 },
      { Date: '20261231T00:00:00', DayName: 'ThuA', DayNumber: 4 },
      { Date: '20270101T00:00:00', DayName: 'FriA', DayNumber: 5 },
    ],
  ]);

  // 8. The master timetable: both weeks of the cycle
  await callLiss('liss.publishTimetable', [AUTH, timetableRows, 2026, null, null, '2026-01-01T00:00:00', '2027-12-17T23:59:00', false]);

  // 9. Daily variations across the school week
  await callLiss('liss.publishDailyData', [
    AUTH,
    '2026-12-28T00:00:00',
    '2027-01-01T23:59:59',
    [
      // Monday: 11MAT 1 P2 moves rooms, Mr Okafor covers for Mrs Wong
      {
        Date: '2026-12-28T00:00:00',
        Period: '2',
        StartTime: '10:00',
        EndTime: '11:00',
        ClassCode: '11MAT 1',
        TeacherIds: 'T02',
        Rooms: 'B12',
        Replacing: 'T03',
      },
      // Tuesday: 11ENG 2 P2 swaps to the library
      {
        Date: '2026-12-29T00:00:00',
        Period: '2',
        ClassCode: '11ENG 2',
        TeacherIds: 'T01',
        Rooms: 'LIB',
        Replacing: 'T07',
      },
      // Wednesday: 11SDD 1 P4 double period in COMP2 with a relief teacher
      {
        Date: '2026-12-30T00:00:00',
        Period: '4',
        ClassCode: '11SDD 1',
        TeacherIds: 'T07',
        Rooms: 'COMP2',
        Replacing: 'T02',
      },
      // Thursday: PE moves from the gym to the athletics track
      {
        Date: '2026-12-31T00:00:00',
        Period: '4',
        ClassCode: '11PE 1',
        TeacherIds: 'T05',
        Rooms: 'TRACK',
      },
      // Friday: Music P3 covered by Ms Dubois's colleague
      {
        Date: '2027-01-01T00:00:00',
        Period: '3',
        ClassCode: '11MUS 1',
        TeacherIds: 'T01',
        Rooms: 'MUS-A',
        Replacing: 'T08',
      },
    ],
  ]);

  console.log('\n✅ Seeded mock teachers, students, classes, timetable, bells and daily changes!');
}

seed().catch((err) => {
  console.error('\n❌ Seed failed:', err);
  process.exit(1);
});

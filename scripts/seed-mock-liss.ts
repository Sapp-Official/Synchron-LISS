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

async function seed() {
  // 1. Handshake test
  await callLiss('liss.hello', []);

  // 2. Arbitrary Teachers
  await callLiss('liss.publishTeachers', [
    AUTH,
    [
      { TeacherId: 'T01', Code: 'JSM', Title: 'Ms', FirstName: 'Jane', Surname: 'Smith' },
      { TeacherId: 'T02', Code: 'BLE', Title: 'Mr', FirstName: 'Ben', Surname: 'Lee' },
      { TeacherId: 'T03', Code: 'ACH', Title: 'Mrs', FirstName: 'Alice', Surname: 'Chen' },
      { TeacherId: 'T04', Code: 'DPA', Title: 'Dr', FirstName: 'David', Surname: 'Patel' },
    ],
  ]);

  // 3. Arbitrary Students (including synchron.work@gmail.com)
  await callLiss('liss.publishStudents', [
    AUTH,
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
        StudentId: '438000004',
        FirstName: 'Nadisha',
        Surname: 'Widanagamagedon',
        Email: 'Nadisha.widanagamagedon@education.nsw.gov.au',
      },
      {
        StudentId: '438000005',
        FirstName: 'Dinosaur',
        Surname: 'Test',
        Email: 'dinosaur890123@gmail.com',
      },
    ],
  ]);

  // 4. Random Classes
  await callLiss('liss.publishClasses', [
    AUTH,
    [
      { ClassCode: '11MAT1', ClassName: 'Mathematics Extension 1', SubjectCode: 'MAT' },
      { ClassCode: '11ENG2', ClassName: 'English Advanced', SubjectCode: 'ENG' },
      { ClassCode: '11PHY1', ClassName: 'Physics', SubjectCode: 'PHY' },
      { ClassCode: '11CHE2', ClassName: 'Chemistry', SubjectCode: 'CHE' },
      { ClassCode: '11SDD1', ClassName: 'Software Design & Development', SubjectCode: 'SDD' },
    ],
  ]);

  // 5. Allocate Classes to Each Student
  await callLiss('liss.publishClassMemberships', [
    AUTH,
    [
      // synchron.work@gmail.com -> MAT, ENG, PHY, SDD
      { StudentId: '438000001', ClassCode: '11MAT1' },
      { StudentId: '438000001', ClassCode: '11ENG2' },
      { StudentId: '438000001', ClassCode: '11PHY1' },
      { StudentId: '438000001', ClassCode: '11SDD1' },

      // Maya -> ENG, CHE, PHY
      { StudentId: '438000002', ClassCode: '11ENG2' },
      { StudentId: '438000002', ClassCode: '11CHE2' },
      { StudentId: '438000002', ClassCode: '11PHY1' },

      // Chloe -> MAT, CHE, SDD
      { StudentId: '438000003', ClassCode: '11MAT1' },
      { StudentId: '438000003', ClassCode: '11CHE2' },
      { StudentId: '438000003', ClassCode: '11SDD1' },

      // Nadisha.widanagamagedon@education.nsw.gov.au -> MAT, ENG, PHY, SDD
      { StudentId: '438000004', ClassCode: '11MAT1' },
      { StudentId: '438000004', ClassCode: '11ENG2' },
      { StudentId: '438000004', ClassCode: '11PHY1' },
      { StudentId: '438000004', ClassCode: '11SDD1' },

      // dinosaur890123@gmail.com -> MAT, ENG, PHY, SDD
      { StudentId: '438000005', ClassCode: '11MAT1' },
      { StudentId: '438000005', ClassCode: '11ENG2' },
      { StudentId: '438000005', ClassCode: '11PHY1' },
      { StudentId: '438000005', ClassCode: '11SDD1' },
    ],
  ]);

  // 6. Cyclical Master Timetable (Day 1)
  await callLiss('liss.publishTimetable', [
    AUTH,
    '2026-12-28',
    [
      { ClassCode: '11ENG2', DayNumber: 1, Period: '1', StartTime: '09:00', EndTime: '10:00', Room: 'A04', TeacherIds: 'T01' },
      { ClassCode: '11MAT1', DayNumber: 1, Period: '2', StartTime: '10:15', EndTime: '11:15', Room: 'C08', TeacherIds: 'T03' },
      { ClassCode: '11PHY1', DayNumber: 1, Period: '3', StartTime: '11:40', EndTime: '12:40', Room: 'LAB2', TeacherIds: 'T04' },
      { ClassCode: '11CHE2', DayNumber: 1, Period: '3', StartTime: '11:40', EndTime: '12:40', Room: 'LAB1', TeacherIds: 'T02' },
      { ClassCode: '11SDD1', DayNumber: 1, Period: '4', StartTime: '13:30', EndTime: '14:30', Room: 'COMP1', TeacherIds: 'T02' },
    ],
  ]);

  // 7. Daily Variations for Monday 2026-12-28 (Room swap + cover teacher on 11MAT1 Period 2)
  await callLiss('liss.publishDailyData', [
    AUTH,
    '2026-12-28T00:00:00',
    '2026-12-28T23:59:59',
    [
      {
        Date: '2026-12-28T00:00:00',
        Period: '2',
        StartTime: '10:15',
        EndTime: '11:15',
        ClassCode: '11MAT1',
        TeacherIds: 'T02', // Mr Lee covering for Mrs Chen
        Rooms: 'B12',      // Room moved from C08 -> B12
        Replacing: 'T03',
      },
    ],
  ]);

  console.log('\n✅ Seeded all mock users, classes, teachers, and variations to Vercel!');
}

seed().catch((err) => {
  console.error('\n❌ Seed failed:', err);
  process.exit(1);
});

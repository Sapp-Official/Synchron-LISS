import { sghsSubjects } from "./sghs-subjects";
import type { SchoolConfig } from "./types";

// The school's own bells, which are the same for every year group and every day: https://sydneygirl-h.schools.nsw.gov.au/school-life/bell-times
// (read on 27 December 2026). That page has one lunch, from 1:25 to 2:05, and the portal splits it into L1 and L2. Sport takes Hive's
// place for Years 7 and 8 on Tuesday, and for Years 9 and 10 on Thursday. Periods 0 and 6 aren't on that page: they were read off a
// timetable's scale, so they're only shown to someone with a class in them. If a year turns out to differ, give it a schedule of its own.
//
// Term dates and public holidays: NSW Department of Education, Eastern division, 2026 and 2027.
// https://education.nsw.gov.au/schooling/calendars/2027
// Week letters assume every term's week 1 is an A week, which fits the one timetable we've seen (Monday 11 May 2026, week
// 4, was "MonB"). An admin can change it for a term, and a student can flip their own.

export const sghs: SchoolConfig = {
  id: "sghs",
  name: "Sydney Girls High School",
  shortName: "SGHS",
  hosts: ["sghs.synchron.work"],
  homeSlotName: "Hive",
  subjects: sghsSubjects,
  defaults: {
    schedules: [
      {
        id: "sghs-bells",
        name: "Whole school",
        yearGroups: [7, 8, 9, 10, 11, 12],
        slots: [
          { id: "0", label: "Period 0", kind: "class", start: "07:50", end: "08:50", optional: true },
          { id: "1", label: "Period 1", kind: "class", start: "08:55", end: "09:55" },
          { id: "2", label: "Period 2", kind: "class", start: "10:00", end: "11:00" },
          { id: "R1", label: "Recess", kind: "break", start: "11:00", end: "11:20" },
          { id: "3", label: "Period 3", kind: "class", start: "11:20", end: "12:20" },
          { id: "4", label: "Period 4", kind: "class", start: "12:25", end: "13:25" },
          { id: "L1", label: "Lunch 1", kind: "break", start: "13:25", end: "13:45" },
          { id: "L2", label: "Lunch 2", kind: "break", start: "13:45", end: "14:05" },
          { id: "HR", label: "Hive", kind: "home", start: "14:05", end: "14:20" },
          { id: "5", label: "Period 5", kind: "class", start: "14:20", end: "15:20" },
          { id: "6", label: "Period 6", kind: "class", start: "15:25", end: "16:25", optional: true },
        ],
      },
    ],
    terms: [
      { id: "2026-1", name: "Term 1", start: "2026-02-02", end: "2026-04-02", weekOne: "2026-01-26", weekOneLetter: "A" },
      { id: "2026-2", name: "Term 2", start: "2026-04-22", end: "2026-07-03", weekOne: "2026-04-20", weekOneLetter: "A" },
      { id: "2026-3", name: "Term 3", start: "2026-07-21", end: "2026-09-25", weekOne: "2026-07-20", weekOneLetter: "A" },
      { id: "2026-4", name: "Term 4", start: "2026-10-13", end: "2026-12-17", weekOne: "2026-10-12", weekOneLetter: "A" },
      { id: "2027-1", name: "Term 1", start: "2027-02-03", end: "2027-04-09", weekOne: "2027-01-25", weekOneLetter: "A" },
      { id: "2027-2", name: "Term 2", start: "2027-04-29", end: "2027-07-02", weekOne: "2027-04-26", weekOneLetter: "A" },
      { id: "2027-3", name: "Term 3", start: "2027-07-20", end: "2027-09-24", weekOne: "2027-07-19", weekOneLetter: "A" },
      { id: "2027-4", name: "Term 4", start: "2027-10-11", end: "2027-12-17", weekOne: "2027-10-11", weekOneLetter: "A" },
    ],
    days: [
      { date: "2026-06-08", type: "off", label: "King's Birthday" },
      { date: "2027-03-26", type: "off", label: "Good Friday" },
      { date: "2027-03-29", type: "off", label: "Easter Monday" },
      { date: "2027-06-14", type: "off", label: "King's Birthday" },
    ],
  },
};

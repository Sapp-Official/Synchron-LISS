import { sghs } from "@/lib/schools/sghs";
import type { SchoolData } from "@/lib/timetable/types";

/** The school when only Year 9 has bells, for testing how the other years open and close. */
export const yearNineOnly: SchoolData = {
  ...sghs.defaults,
  schedules: [{ ...sghs.defaults.schedules[0], id: "sghs-year-9", name: "Year 9", yearGroups: [9] }],
};

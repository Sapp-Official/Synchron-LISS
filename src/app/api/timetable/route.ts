import { route } from "@/server/http/route";
import { getLissTimetable } from "@/server/liss-timetable";

export const GET = route({ access: "user", brake: { name: "timetable-read", max: 60, seconds: 60 } }, async ({ db, user, url }) => {
  const timetable = await getLissTimetable(db, user, url.searchParams.get("date"));
  return { timetable };
});

const lissOnly = () =>
  Response.json(
    { code: "LISS_ONLY", message: "Timetables are synced through LISS and can't be edited manually." },
    { status: 405, headers: { Allow: "GET" } },
  );

export const PUT = lissOnly;
export const DELETE = lissOnly;

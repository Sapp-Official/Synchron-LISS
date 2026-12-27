<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Synchron for schools

A timetable app for students. One codebase serves every school by hostname, and Sydney Girls High (`sghs.synchron.work`) is the first.
**This repository is a demo of LISS**, the standard that timetabling systems such as Edval use to send data to other software. The app that
students use is a separate repository, `Timetable-Unified`, which reads screenshots instead. Don't copy changes between the two unasked.

## Finding your way around

| | |
| --- | --- |
| `src/lib/timetable` | `engine.ts` decides what a day looks like: weeks, bells and terms. Don't work those out anywhere else. `time.ts` is Sydney time |
| `src/lib/schools` | Each school's bells, terms and subjects, used until an admin saves their own |
| `src/lib/api/contract.ts`, `docs/CONTRACT.md` | What the browser and server say to each other. Change both sides together |
| `src/server` | Accounts, database and admin |
| `src/app/api/liss/route.ts` | Receives LISS calls. `src/app/api/timetable/route.ts` turns what arrived into one student's timetable |
| `src/lib/client` | The copy kept on the device, offline changes, and a made-up server for development (`fixtures`) |
| `src/components` | `ui` is for anywhere, `ring` is the day ring, and the rest are named after their pages |

## Rules

- Dates are `YYYY-MM-DD` strings in Sydney time. Use `time.ts`, never the device's own time zone.
- Read `DESIGN.md` before touching anything visible.
- Never commit real students' or teachers' names, a real timetable, or a key. Test data is made up (`src/lib/timetable/fixtures.ts`).
- Students' names, emails and ids from LISS are only ever stored as keyed hashes. Never log a LISS request or its contents.
- A subject's id comes from its name. Don't rename one in `sghs-subjects.ts`: add the other spelling to `also`.
- Words in the app: short, plain, sentence case, Australian spelling. No emoji, no exclamation marks doing the work.

## Bells

The defaults in `src/lib/schools/sghs.ts` are the school's published bells, the same for every year group:
https://sydneygirl-h.schools.nsw.gov.au/school-life/bell-times. Once an admin saves bells in the app, the saved ones are used and changing
this file does nothing on that site. Tests that open and close year groups use `src/test/year-nine.ts`, not the defaults.

## LISS

- The standard: https://liss.net.au/docs/api. Every call is JSON-RPC to `POST /api/liss`, with the credentials as the first parameter.
- It needs `LISS_SCHOOL`, `LISS_USERNAME`, `LISS_PASSWORD` and `LISS_HASH_SALT`. Changing the salt disconnects every student until they're sent again.
- Days are numbered through the cycle: 1 to 5 are week A, 6 to 10 are week B.
- The timetable and bell times are whole snapshots that replace what was there. Daily changes replace only the dates they cover. Memberships
  replace the classes of each student who's mentioned, and nobody else's.
- One lesson with two teachers arrives as two rows with the same class, day and period. That's normal, so both are kept on one lesson.
- Nothing is changed by a call that makes no sense. Every replacement is one transaction, so a failure leaves what was there. An empty
  timetable or set of bells is refused, because no school has one. Keep it that way: this data is a whole school's day.
- In an upsert, set columns with `incoming()`. Naming the column itself writes its old value back.

## Checking your work

`npm run typecheck`, `npm run lint`, `npm test` and `npm run build` should all pass. Browser tests are `npm run e2e:app` (made-up server),
`npm run e2e:admin` (real server) and `npm run e2e landing auth`. `NEXT_PUBLIC_FIXTURES=1 npm run dev` signs you in as a made-up student
with no database, and `?at=2026-05-11T09:20` sets the clock.

`npm run test:liss` sends a made-up school to a running server, in the shapes Atlantis and Edval use. It replaces the timetable, bells and
daily changes on whatever it's pointed at, so only ever use it locally. `src/app/api/liss/liss.test.ts` checks the rest.

Don't edit the files in `drizzle` by hand. Change `src/server/db/schema.ts`, run `npm run db:generate`, and commit everything it writes.

## Not finished

The app never asks for the LISS timetable, so students don't see it: nothing in `src/lib/client` calls `GET /api/timetable`. That's
deliberate for now, because this only shows that the school's data can be received. LISS bell times are stored and not used either.

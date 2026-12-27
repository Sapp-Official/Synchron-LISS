/**
 * Brings the database up to date with the SQL in drizzle/. Runs before every Vercel build (see vercel.json), and by hand
 * with `npm run db:migrate`.
 *
 * - Two deploys at once are fine: the second waits for the first, then finds nothing left to do.
 * - Everything new is applied in one transaction, so a mistake leaves the database as it was and fails the build. The
 *   version that's already live keeps running.
 * - The old version is still serving people while this runs, so only ever add things in the same deploy that starts using
 *   them. Remove a column a deploy later.
 * - Previews leave the database alone unless MIGRATE_PREVIEWS=1, because a preview might be connected to the real one.
 *   Set it once previews have a database branch each (docs/SETUP.md).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/**
 * The LISS migration was first dated 26 April 2027. Anything made before then would look older than it, and be skipped without a word by
 * a database that had run it, so that date is put right wherever it was written down.
 */
const MISDATED = { was: 1_808_700_000_000, is: 1_798_338_000_000 };
const LOCK = 7_265_410; // any number, as long as it's always this one
const root = path.dirname(import.meta.dirname);

const main = async () => {
  if (!process.env.VERCEL && existsSync(path.join(root, ".env.local"))) process.loadEnvFile(path.join(root, ".env.local"));
  const { VERCEL_ENV, MIGRATE_PREVIEWS } = process.env;

  if (VERCEL_ENV === "preview" && MIGRATE_PREVIEWS !== "1") {
    console.log("migrate: this is a preview, so the database was left alone. Set MIGRATE_PREVIEWS=1 if previews have their own.");
    return;
  }
  const pooled = process.env.DATABASE_URL_UNPOOLED || process.env.LISS_POSTGRES_URL_NON_POOLING
    || process.env.DATABASE_URL || process.env.LISS_DATABASE_URL || process.env.LISS_POSTGRES_PRISMA_URL;
  if (!pooled) {
    console.log("migrate: DATABASE_URL isn't set, so there's nothing to do yet. Add a database, then deploy again.");
    return;
  }
  // The lock belongs to a connection, and Neon's pooler hands connections around. Its direct address is the same without "-pooler".
  const url = pooled.replace(/-pooler(\.[^/@]*neon\.tech)/, "$1").replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, "$1verify-full");

  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20_000 });
  await client.connect();
  try {
    await client.query("set lock_timeout = '120s'");
    await client.query("select pg_advisory_lock($1)", [LOCK]);
    const before = await applied(client);
    if (before) await client.query("update drizzle.__drizzle_migrations set created_at = $1 where created_at = $2", [MISDATED.is, MISDATED.was]);
    await migrate(drizzle(client), { migrationsFolder: path.join(root, "drizzle") });
    const count = (await applied(client)) - before;
    console.log(count ? `migrate: applied ${count} new ${count === 1 ? "file" : "files"}.` : "migrate: already up to date.");
  } finally {
    await client.end(); // which lets go of the lock
  }
};

const applied = async (client) => {
  const { rows } = await client.query("select to_regclass('drizzle.__drizzle_migrations') is not null as there");
  if (!rows[0].there) return 0;
  return Number((await client.query("select count(*) from drizzle.__drizzle_migrations")).rows[0].count);
};

main().catch((error) => {
  // The address has the password in it, so only the reason is printed.
  console.error(`migrate: failed. ${error.message}`);
  process.exit(1);
});

import "server-only";
import { SCHOOLS } from "@/lib/schools";

/** Every environment variable the server reads, in one place. They're read when they're needed, so a build works with none set. */

/** The owner has to fix something. The details go to the server log and the student sees a plain message. */
export class ConfigError extends Error {
  name = "ConfigError";
}

const read = (name: string) => process.env[name]?.trim() || undefined;

export const isProduction = () => process.env.NODE_ENV === "production";

// Neon integrations can prefix injected variables with the project name (LISS_ here).
export const databaseUrl = () => read("DATABASE_URL") ?? read("LISS_DATABASE_URL") ?? read("LISS_POSTGRES_PRISMA_URL");

/** Where development keeps its database. Somewhere else for tests in a browser, so they don't touch what you're working with. */
export const localDataDir = () => read("LOCAL_DATA_DIR") ?? ".data";

export const authSecret = () => {
  const secret = read("BETTER_AUTH_SECRET");
  if (secret && secret.length >= 32) return secret;
  if (isProduction()) {
    throw new ConfigError("BETTER_AUTH_SECRET is missing or shorter than 32 characters. Make one with: openssl rand -base64 32");
  }
  return secret ?? "for-development-only-not-a-real-secret-at-all";
};

/** Where the app lives. Only a fallback: links are built for the host the request came in on, when it's one of ours. */
export const appUrl = () => {
  const url = read("NEXT_PUBLIC_APP_URL")?.replace(/\/+$/, "");
  if (url) return url;
  return isProduction() ? `https://${Object.values(SCHOOLS)[0].hosts[0]}` : "http://localhost:3000";
};

/** Hostnames Vercel gives this deployment, so previews can sign in too. */
export const vercelHosts = () =>
  ["VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"].flatMap((name) => read(name)?.toLowerCase() ?? []);

export const adminEmails = () =>
  new Set(
    (read("ADMIN_EMAILS") ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );

export const googleCredentials = () => {
  const clientId = read("GOOGLE_CLIENT_ID");
  const clientSecret = read("GOOGLE_CLIENT_SECRET");
  return clientId && clientSecret ? { clientId, clientSecret } : null;
};

export const resendKey = () => read("RESEND_API_KEY");
export const emailFrom = () => read("EMAIL_FROM") ?? "Synchron <hello@synchron.work>";

export const lissIsConfigured = () => Boolean(read("LISS_SCHOOL") && read("LISS_USERNAME") && read("LISS_PASSWORD") && read("LISS_HASH_SALT"));

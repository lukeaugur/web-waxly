import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

const DEV_FALLBACK_SECRET = "waxly-local-dev-secret-change-in-production";

export function resolveAuthSecret(secretFilePath?: string): string {
  const envSecret = process.env.BETTER_AUTH_SECRET?.trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV !== "production") {
    return DEV_FALLBACK_SECRET;
  }

  const dbPath = process.env.WAXLY_DB_PATH || path.join(process.cwd(), "data", "waxly.db");
  const targetPath = secretFilePath ?? path.join(path.dirname(dbPath), ".auth-secret");
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ targetPath)) {
      const existing = fs.readFileSync(/*turbopackIgnore: true*/ targetPath, "utf8").trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(targetPath, `${generated}\n`, { mode: 0o600 });
    return generated;
  } catch (error) {
    // Emit a loud error instead of silently rotating sessions on every restart.
    console.error(
      "[waxly:auth] Failed to read or persist .auth-secret; falling back to ephemeral secret. Set BETTER_AUTH_SECRET or fix data directory permissions.",
      error
    );
    return crypto.randomBytes(32).toString("hex");
  }
}

export function resolveTrustedOrigins(request?: Request): string[] {
  const origins = new Set<string>([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3100",
  ]);

  for (const candidate of [process.env.BETTER_AUTH_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    const trimmed = candidate?.trim();
    if (trimmed) {
      try {
        origins.add(new URL(trimmed).origin);
      } catch {
        // Ignore malformed URL env values
      }
    }
  }

  const extra = process.env.BETTER_AUTH_TRUSTED_ORIGINS;
  if (extra) {
    for (const part of extra.split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        origins.add(new URL(trimmed).origin);
      } catch {
        // Ignore malformed entries
      }
    }
  }

  if (request) {
    const baseURL =
      process.env.BETTER_AUTH_URL?.trim() ||
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      "http://localhost:3000";
    const trustProxy =
      process.env.TRUSTED_PROXY_HEADERS === "true" || baseURL.startsWith("https://");
    const originHeader = request.headers.get("origin")?.trim();
    const requestHost = (
      trustProxy
        ? (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))
        : request.headers.get("host")
    )
      ?.split(",")[0]
      ?.trim()
      ?.toLowerCase();

    if (originHeader && requestHost) {
      try {
        const originUrl = new URL(originHeader);
        if (
          (originUrl.protocol === "http:" || originUrl.protocol === "https:") &&
          originUrl.host.toLowerCase() === requestHost
        ) {
          origins.add(originUrl.origin);
        }
      } catch {
        // Ignore invalid origin headers
      }
    }
  }

  return Array.from(origins);
}

function createAuthInstance() {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const baseURL =
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "http://localhost:3000";

  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: "sqlite",
      schema,
    }),
    secret: resolveAuthSecret(),
    baseURL,
    trustedOrigins: (request) => resolveTrustedOrigins(request),
    advanced: {
      trustedProxyHeaders:
        process.env.TRUSTED_PROXY_HEADERS === "true" || baseURL.startsWith("https://"),
    },
    emailAndPassword: {
      enabled: true,
    },
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google"],
        allowDifferentEmails: true,
      },
    },
    ...(googleClientId && googleClientSecret
      ? {
          socialProviders: {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
            },
          },
        }
      : {}),
    plugins: [nextCookies()],
  });
}

let cachedAuth: ReturnType<typeof createAuthInstance> | null = null;

export function getAuth() {
  if (!cachedAuth) {
    cachedAuth = createAuthInstance();
  }
  return cachedAuth;
}

export type AuthSession = ReturnType<typeof createAuthInstance>["$Infer"]["Session"];

export async function getServerSession(): Promise<AuthSession | null> {
  return getAuth().api.getSession({
    headers: await headers(),
  });
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export interface LinkedAccountSummary {
  id: string;
  providerId: string;
}

/** Returns the auth accounts linked to a user (e.g. `credential`, `google`). */
export function getLinkedAccounts(userId: string): LinkedAccountSummary[] {
  if (!userId) return [];
  const db = getDb();
  return db
    .select({ id: schema.account.id, providerId: schema.account.providerId })
    .from(schema.account)
    .where(eq(schema.account.userId, userId))
    .all();
}

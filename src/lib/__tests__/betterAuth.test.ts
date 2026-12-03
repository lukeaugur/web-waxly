import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { cards, collections, user } from "@/db/schema";
import {
  isGoogleAuthConfigured,
  resolveAuthSecret,
  resolveTrustedOrigins,
} from "@/lib/betterAuth";

describe("Better Auth schema & user context", () => {
  it("supports creating users and scoping collections and cards to userId", () => {
    const { db, sqlite } = createDb(":memory:");
    const now = Date.now();

    db.insert(user)
      .values({
        id: "user-1",
        name: "Test Collector",
        email: "test@waxly.local",
        emailVerified: true,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      })
      .run();

    db.insert(collections)
      .values({
        id: "col-1",
        userId: "user-1",
        name: "Main Binder",
        type: "binder",
        description: "",
        createdAt: now,
      })
      .run();

    db.insert(cards)
      .values({
        id: "card-1",
        userId: "user-1",
        collectionId: "col-1",
        category: "mtg",
        name: "Black Lotus",
        setName: "Alpha",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const storedCards = db.select().from(cards).all();
    expect(storedCards).toHaveLength(1);
    expect(storedCards[0]?.userId).toBe("user-1");

    sqlite.close();
  });

  it("reports Google auth configuration status from env", () => {
    expect(typeof isGoogleAuthConfigured()).toBe("boolean");
  });

  it("allows same-host custom Unraid ports in resolveTrustedOrigins while rejecting mismatched origins", () => {
    const sameOriginReq = new Request("http://192.168.1.50:3847/api/auth/sign-in/email", {
      headers: {
        host: "192.168.1.50:3847",
        origin: "http://192.168.1.50:3847",
      },
    });
    expect(resolveTrustedOrigins(sameOriginReq)).toContain("http://192.168.1.50:3847");

    const csrfReq = new Request("http://192.168.1.50:3847/api/auth/sign-in/email", {
      headers: {
        host: "192.168.1.50:3847",
        origin: "https://evil.example.com",
      },
    });
    expect(resolveTrustedOrigins(csrfReq)).not.toContain("https://evil.example.com");
  });

  it("persists a generated auth secret in production when BETTER_AUTH_SECRET is unset", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "waxly-secret-"));
    const secretFile = path.join(tmpDir, ".auth-secret");
    const origNodeEnv = process.env.NODE_ENV;
    const origSecret = process.env.BETTER_AUTH_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.BETTER_AUTH_SECRET;

      const first = resolveAuthSecret(secretFile);
      const second = resolveAuthSecret(secretFile);
      expect(first.length).toBeGreaterThanOrEqual(32);
      expect(second).toBe(first);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
      if (origSecret !== undefined) process.env.BETTER_AUTH_SECRET = origSecret;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

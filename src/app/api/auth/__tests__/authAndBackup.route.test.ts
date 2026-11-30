import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb, type WaxlyDb } from "@/db";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";

let activeDb: WaxlyDb;
let activeSqlite: { close: () => void } | null = null;

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: () => activeDb,
  };
});

vi.mock("@/lib/authContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authContext")>();
  return {
    ...actual,
    getRequestUserId: async () => TEST_USER_ID,
  };
});

import { DELETE as logoutAuth, GET as checkAuth, POST as loginAuth } from "../route";
import { GET as exportBackup, POST as restoreBackup } from "../../backup/route";
import { POST as importCsv } from "../../import/csv/route";

describe("Auth, Backup, and CSV Import API routes", () => {
  const origToken = process.env.WAXLY_ACCESS_TOKEN;

  afterEach(() => {
    process.env.WAXLY_ACCESS_TOKEN = origToken;
    activeSqlite?.close();
    activeSqlite = null;
  });

  it("enforces WAXLY_ACCESS_TOKEN on /api/auth and sets/clears auth cookie", async () => {
    process.env.WAXLY_ACCESS_TOKEN = "super-secret-vault-token";

    const unauth = await checkAuth(new Request("http://localhost/api/auth"));
    expect((await unauth.json()) as { authRequired: boolean; authenticated: boolean }).toEqual({
      authRequired: true,
      authenticated: false,
    });

    const badLogin = await loginAuth(
      new Request("http://localhost/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "wrong" }),
      })
    );
    expect(badLogin.status).toBe(401);

    const okLogin = await loginAuth(
      new Request("http://localhost/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "super-secret-vault-token" }),
      })
    );
    expect(okLogin.status).toBe(200);
    expect(okLogin.headers.get("set-cookie")).toContain("waxly_token=");

    const del = await logoutAuth();
    expect(del.status).toBe(200);
  });

  it("handles CSV import validation/limits and backup export/restore", async () => {
    const { db, sqlite } = createDb(":memory:");
    ensureTestUser(db);
    activeDb = db;
    activeSqlite = sqlite;

    const missingCsv = await importCsv(
      new Request("http://localhost/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    expect(missingCsv.status).toBe(400);

    const okCsv = await importCsv(
      new Request("http://localhost/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csv: "category,name,set_name,quantity,market_value\nmtg,Sol Ring,Commander,2,1.50",
        }),
      })
    );
    expect(okCsv.status).toBe(200);
    expect(((await okCsv.json()) as { imported: number }).imported).toBe(1);

    const exp = await exportBackup(new Request("http://localhost/api/backup"));
    expect(exp.status).toBe(200);
    const snapshot = (await exp.json()) as { cards: unknown[] };
    expect(snapshot.cards).toHaveLength(1);

    const badRestore = await restoreBackup(
      new Request("http://localhost/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invalid: true }),
      })
    );
    expect(badRestore.status).toBe(400);

    const okRestore = await restoreBackup(
      new Request("http://localhost/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "merge", backup: snapshot }),
      })
    );
    expect(okRestore.status).toBe(200);
  });
});

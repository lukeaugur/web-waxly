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
    withAuth:
      <TReq extends Request = Request, TArgs extends unknown[] = []>(
        handler: (req: TReq, userId: string, ...args: TArgs) => Promise<Response> | Response
      ) =>
      (req: TReq, ...args: TArgs) =>
        handler(req, TEST_USER_ID, ...args),
  };
});

import { GET as exportBackup, POST as restoreBackup } from "../../backup/route";
import { POST as importCsv } from "../../import/csv/route";

describe("Backup and CSV Import API routes", () => {
  afterEach(() => {
    activeSqlite?.close();
    activeSqlite = null;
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

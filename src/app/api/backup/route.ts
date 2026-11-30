import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { getRequestUserId, unauthorizedResponse } from "@/lib/authContext";
import { exportVaultBackup, restoreVaultBackup, vaultBackupSchema } from "@/lib/backup";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const restoreRequestSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  backup: vaultBackupSchema,
});

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  const db = getDb();
  const backup = exportVaultBackup(db);
  const dateStr = new Date().toISOString().slice(0, 10);

  return new NextResponse(JSON.stringify(backup, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="waxly-vault-${dateStr}.json"`,
    },
  });
}

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return unauthorizedResponse();

  try {
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "Backup file exceeds 25 MB limit" }, { status: 413 });
    }
    const body = await request.json();
    const parsed = restoreRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vault backup file", issues: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const db = getDb();
    const counts = restoreVaultBackup(db, parsed.data.backup, parsed.data.mode, userId);
    return NextResponse.json({ ok: true, ...counts });
  } catch (error) {
    logger.error("api/backup", "POST restore failed", error);
    return NextResponse.json({ error: "Failed to restore backup" }, { status: 400 });
  }
}

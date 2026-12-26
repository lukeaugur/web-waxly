import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { withAuth } from "@/lib/authContext";
import { exportVaultBackup, restoreVaultBackup, vaultBackupSchema } from "@/lib/backup";
import { toUtcDateKey } from "@/lib/format";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const restoreRequestSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  backup: vaultBackupSchema,
});

export const GET = withAuth(async (_request, userId) => {
  const db = getDb();
  const backup = exportVaultBackup(db, userId);
  const dateStr = toUtcDateKey();

  return new NextResponse(JSON.stringify(backup, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="waxly-vault-${dateStr}.json"`,
    },
  });
}, "api/backup");

export const POST = withAuth(async (request, userId) => {
  try {
    const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_BACKUP_BYTES) {
      return NextResponse.json({ error: "Backup file exceeds 25 MB limit" }, { status: 413 });
    }
    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_BACKUP_BYTES) {
      return NextResponse.json({ error: "Backup file exceeds 25 MB limit" }, { status: 413 });
    }
    const body = JSON.parse(rawText) as unknown;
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
}, "api/backup");

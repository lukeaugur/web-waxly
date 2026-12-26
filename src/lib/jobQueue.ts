import crypto from "node:crypto";
import { and, desc, eq, inArray, lt, notInArray } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { jobs } from "@/db/schema";

export type JobType = "price_sync" | "images_backfill";
export type JobStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

const ACTIVE_STATUSES: JobStatus[] = ["pending", "running"];
const DEFAULT_MAX_JOB_AGE_MS = 30 * 60 * 1000;
const MAX_ERROR_LENGTH = 240;

function clampNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function sanitizeJobError(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "Job failed";
  const singleLine = raw.replace(/\s+/g, " ").trim();
  if (!singleLine) return "Job failed";
  return singleLine.length > MAX_ERROR_LENGTH
    ? `${singleLine.slice(0, MAX_ERROR_LENGTH)}…`
    : singleLine;
}

function safeSerializeResult(result: unknown): string {
  try {
    return JSON.stringify(result ?? {});
  } catch {
    return JSON.stringify({ serializationError: true });
  }
}

function requireUserId(userId: string, context: string): string {
  const trimmed = userId.trim();
  if (!trimmed) {
    throw new Error(`userId is required for ${context}`);
  }
  return trimmed;
}

/** Creates a new background job row in SQLite for `userId`. */
export function createJob(db: WaxlyDb, type: JobType, total = 0, userId: string) {
  const ownerId = requireUserId(userId, "createJob");
  const id = crypto.randomUUID();
  const now = Date.now();
  const row = {
    id,
    userId: ownerId,
    type,
    status: "pending" as const,
    progress: 0,
    total: clampNonNegativeInt(total),
    resultJson: "{}",
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(jobs).values(row).run();
  return row;
}

/** Updates an active job to running and records clamped incremental progress. */
export function updateJobProgress(
  db: WaxlyDb,
  id: string,
  progress: number,
  total?: number
): void {
  db.update(jobs)
    .set({
      status: "running",
      progress: clampNonNegativeInt(progress),
      ...(total !== undefined ? { total: clampNonNegativeInt(total) } : {}),
      updatedAt: Date.now(),
    })
    .where(and(eq(jobs.id, id), inArray(jobs.status, ACTIVE_STATUSES)))
    .run();
}

/** Marks an active job completed with a safely serialized JSON summary payload. */
export function completeJob(db: WaxlyDb, id: string, result: unknown): void {
  db.update(jobs)
    .set({
      status: "completed",
      resultJson: safeSerializeResult(result),
      updatedAt: Date.now(),
    })
    .where(and(eq(jobs.id, id), inArray(jobs.status, ACTIVE_STATUSES)))
    .run();
}

/** Marks a pending or running job as cancelled, optionally scoped by `userId`. */
export function cancelJob(db: WaxlyDb, id: string, userId?: string) {
  const conditions = [eq(jobs.id, id), inArray(jobs.status, ACTIVE_STATUSES)];
  if (userId) conditions.push(eq(jobs.userId, userId));
  const res = db
    .update(jobs)
    .set({
      status: "cancelled",
      error: "Cancelled by user",
      updatedAt: Date.now(),
    })
    .where(and(...conditions))
    .run();
  if (res.changes === 0) return null;
  const selectScope = userId ? and(eq(jobs.id, id), eq(jobs.userId, userId)) : eq(jobs.id, id);
  return db.select().from(jobs).where(selectScope).get() ?? null;
}

/** Checks whether a job has been cooperatively cancelled. */
export function isJobCancelled(db: WaxlyDb, id: string): boolean {
  const row = db.select({ status: jobs.status }).from(jobs).where(eq(jobs.id, id)).get();
  return row?.status === "cancelled";
}

/** Marks an active job failed with a sanitized, single-line error message. */
export function failJob(db: WaxlyDb, id: string, err: unknown): void {
  db.update(jobs)
    .set({
      status: "failed",
      error: sanitizeJobError(err),
      updatedAt: Date.now(),
    })
    .where(and(eq(jobs.id, id), inArray(jobs.status, ACTIVE_STATUSES)))
    .run();
}

/** Transitions abandoned pending/running jobs older than `maxAgeMs` to failed. */
export function recoverStaleJobs(
  db: WaxlyDb,
  maxAgeMs: number = DEFAULT_MAX_JOB_AGE_MS,
  nowMs: number = Date.now()
): number {
  const cutoff = nowMs - Math.max(1_000, maxAgeMs);
  const res = db
    .update(jobs)
    .set({
      status: "failed",
      error: "Job interrupted or timed out before completing",
      updatedAt: nowMs,
    })
    .where(and(inArray(jobs.status, ACTIVE_STATUSES), lt(jobs.updatedAt, cutoff)))
    .run();
  return res.changes;
}

/** Prunes old terminal jobs for `userId`, keeping the most recent `keepLatest` rows. */
export function pruneOldJobs(db: WaxlyDb, userId: string, keepLatest = 50): number {
  const ownerId = requireUserId(userId, "pruneOldJobs");
  const keepCount = Math.max(1, Math.min(500, Math.floor(keepLatest)));
  const keepIds = db
    .select({ id: jobs.id })
    .from(jobs)
    .where(eq(jobs.userId, ownerId))
    .orderBy(desc(jobs.createdAt))
    .limit(keepCount)
    .all()
    .map((r) => r.id);

  if (keepIds.length === 0) return 0;
  const res = db
    .delete(jobs)
    .where(
      and(
        eq(jobs.userId, ownerId),
        notInArray(jobs.status, ACTIVE_STATUSES),
        notInArray(jobs.id, keepIds)
      )
    )
    .run();
  return res.changes;
}

/** Lists the most recent background jobs for `userId`, ordered newest-first. */
export function listRecentJobs(db: WaxlyDb, limit = 20, userId?: string) {
  const clampedLimit = Math.max(1, Math.min(100, Math.floor(limit || 20)));
  const base = db.select().from(jobs);
  const query = userId ? base.where(eq(jobs.userId, userId)) : base;
  return query.orderBy(desc(jobs.createdAt)).limit(clampedLimit).all();
}

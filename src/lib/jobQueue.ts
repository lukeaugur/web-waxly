import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { WaxlyDb } from "@/db";
import { jobs } from "@/db/schema";

export type JobType = "price_sync" | "clip_preindex" | "images_backfill";
export type JobStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

/** Creates a new background job row in SQLite. */
export function createJob(db: WaxlyDb, type: JobType, total = 0, userId = "waxly-test-user") {
  const id = crypto.randomUUID();
  const now = Date.now();
  const row = {
    id,
    userId,
    type,
    status: "pending" as const,
    progress: 0,
    total,
    resultJson: "{}",
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(jobs).values(row).run();
  return row;
}

/** Updates a job to running and records incremental progress unless already cancelled. */
export function updateJobProgress(
  db: WaxlyDb,
  id: string,
  progress: number,
  total?: number
): void {
  db.update(jobs)
    .set({
      status: "running",
      progress,
      ...(total !== undefined ? { total } : {}),
      updatedAt: Date.now(),
    })
    .where(and(eq(jobs.id, id), inArray(jobs.status, ["pending", "running"])))
    .run();
}

/** Marks a job completed with a JSON summary payload unless already cancelled. */
export function completeJob(db: WaxlyDb, id: string, result: unknown): void {
  db.update(jobs)
    .set({
      status: "completed",
      resultJson: JSON.stringify(result ?? {}),
      updatedAt: Date.now(),
    })
    .where(and(eq(jobs.id, id), inArray(jobs.status, ["pending", "running"])))
    .run();
}

/** Marks a pending or running job as cancelled, optionally scoped by userId. */
export function cancelJob(db: WaxlyDb, id: string, userId?: string) {
  const conditions = [eq(jobs.id, id), inArray(jobs.status, ["pending", "running"])];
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
  return db.select().from(jobs).where(eq(jobs.id, id)).get() ?? null;
}

/** Checks whether a job has been cooperatively cancelled. */
export function isJobCancelled(db: WaxlyDb, id: string): boolean {
  const row = db
    .select({ status: jobs.status })
    .from(jobs)
    .where(eq(jobs.id, id))
    .get();
  return row?.status === "cancelled";
}

/** Marks a job failed with an error message unless already cancelled. */
export function failJob(db: WaxlyDb, id: string, err: unknown): void {
  db.update(jobs)
    .set({
      status: "failed",
      error: err instanceof Error ? err.message : String(err),
      updatedAt: Date.now(),
    })
    .where(and(eq(jobs.id, id), inArray(jobs.status, ["pending", "running"])))
    .run();
}

/** Lists the most recent background jobs ordered newest-first. */
export function listRecentJobs(db: WaxlyDb, limit = 20, userId?: string) {
  const base = db.select().from(jobs);
  const query = userId ? base.where(eq(jobs.userId, userId)) : base;
  return query
    .orderBy(desc(jobs.createdAt))
    .limit(Math.max(1, Math.min(100, limit)))
    .all();
}

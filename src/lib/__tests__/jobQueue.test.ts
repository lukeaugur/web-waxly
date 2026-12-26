import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { jobs } from "@/db/schema";
import { ensureTestUser, TEST_USER_ID } from "@/db/seed";
import {
  cancelJob,
  completeJob,
  createJob,
  failJob,
  isJobCancelled,
  listRecentJobs,
  pruneOldJobs,
  recoverStaleJobs,
  updateJobProgress,
} from "../jobQueue";

describe("jobQueue", () => {
  it("creates, updates, completes, and fails background jobs in SQLite", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const job1 = createJob(db, "price_sync", 10, TEST_USER_ID);
      expect(job1.status).toBe("pending");

      updateJobProgress(db, job1.id, 5, 10);
      completeJob(db, job1.id, { updated: 5 });

      const job2 = createJob(db, "images_backfill", 20, TEST_USER_ID);
      failJob(db, job2.id, new Error("Network timeout"));

      const list = listRecentJobs(db, 10, TEST_USER_ID);
      expect(list).toHaveLength(2);
      const byId = new Map(list.map((j) => [j.id, j]));
      expect(byId.get(job1.id)?.status).toBe("completed");
      expect(byId.get(job1.id)?.resultJson).toBe('{"updated":5}');
      expect(byId.get(job2.id)?.status).toBe("failed");
      expect(byId.get(job2.id)?.error).toBe("Network timeout");
    } finally {
      sqlite.close();
    }
  });

  it("cooperatively cancels running jobs and prevents subsequent overwrites", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const job = createJob(db, "price_sync", 25, TEST_USER_ID);
      updateJobProgress(db, job.id, 4, 25);

      expect(isJobCancelled(db, job.id)).toBe(false);
      const cancelled = cancelJob(db, job.id, TEST_USER_ID);
      expect(cancelled?.status).toBe("cancelled");
      expect(isJobCancelled(db, job.id)).toBe(true);

      updateJobProgress(db, job.id, 10, 25);
      completeJob(db, job.id, { updated: 10 });
      failJob(db, job.id, new Error("late error"));

      const list = listRecentJobs(db, 10, TEST_USER_ID);
      expect(list[0]?.status).toBe("cancelled");
      expect(list[0]?.progress).toBe(4);
      expect(cancelJob(db, job.id, TEST_USER_ID)).toBeNull();
    } finally {
      sqlite.close();
    }
  });

  it("rejects empty userId, sanitizes errors, handles circular results, and clamps progress", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      expect(() => createJob(db, "price_sync", 10, "   ")).toThrow("userId is required");

      const job = createJob(db, "price_sync", -5, TEST_USER_ID);
      expect(job.total).toBe(0);

      updateJobProgress(db, job.id, Number.NaN, Number.POSITIVE_INFINITY);
      const afterUpdate = db.select().from(jobs).where(eq(jobs.id, job.id)).get();
      expect(afterUpdate?.progress).toBe(0);
      expect(afterUpdate?.total).toBe(0);

      const circular: Record<string, unknown> = {};
      circular.self = circular;
      completeJob(db, job.id, circular);
      const afterComplete = db.select().from(jobs).where(eq(jobs.id, job.id)).get();
      expect(afterComplete?.resultJson).toBe('{"serializationError":true}');

      const job2 = createJob(db, "images_backfill", 1, TEST_USER_ID);
      failJob(db, job2.id, new Error(`Line1\nLine2\n${"x".repeat(400)}`));
      const failed = db.select().from(jobs).where(eq(jobs.id, job2.id)).get();
      expect(failed?.error).not.toContain("\n");
      expect(failed?.error!.length).toBeLessThanOrEqual(241);
    } finally {
      sqlite.close();
    }
  });

  it("recovers stale active jobs and prunes old terminal jobs without touching active ones", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const nowMs = Date.now();
      const stale = createJob(db, "price_sync", 10, TEST_USER_ID);
      const fresh = createJob(db, "price_sync", 10, TEST_USER_ID);

      db.update(jobs)
        .set({ status: "running", updatedAt: nowMs - 31 * 60 * 1000 })
        .where(eq(jobs.id, stale.id))
        .run();
      db.update(jobs)
        .set({ status: "running", updatedAt: nowMs - 5 * 60 * 1000 })
        .where(eq(jobs.id, fresh.id))
        .run();

      const recovered = recoverStaleJobs(db, 30 * 60 * 1000, nowMs);
      expect(recovered).toBe(1);
      expect(db.select().from(jobs).where(eq(jobs.id, stale.id)).get()?.status).toBe("failed");
      expect(db.select().from(jobs).where(eq(jobs.id, fresh.id)).get()?.status).toBe("running");

      // Create 5 completed jobs and prune to keepLatest=2; active running job must survive
      for (let i = 0; i < 5; i++) {
        const j = createJob(db, "images_backfill", 1, TEST_USER_ID);
        completeJob(db, j.id, { i });
        db.update(jobs)
          .set({ createdAt: nowMs - (10 - i) * 1000 })
          .where(eq(jobs.id, j.id))
          .run();
      }
      const pruned = pruneOldJobs(db, TEST_USER_ID, 2);
      expect(pruned).toBeGreaterThanOrEqual(4);
      expect(db.select().from(jobs).where(eq(jobs.id, fresh.id)).get()?.status).toBe("running");
    } finally {
      sqlite.close();
    }
  });
});

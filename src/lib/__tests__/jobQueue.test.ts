import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { ensureTestUser } from "@/db/seed";
import {
  cancelJob,
  completeJob,
  createJob,
  failJob,
  isJobCancelled,
  listRecentJobs,
  updateJobProgress,
} from "../jobQueue";

describe("jobQueue", () => {
  it("creates, updates, completes, and fails background jobs in SQLite", () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      ensureTestUser(db);
      const job1 = createJob(db, "price_sync", 10);
      expect(job1.status).toBe("pending");

      updateJobProgress(db, job1.id, 5, 10);
      completeJob(db, job1.id, { updated: 5 });

      const job2 = createJob(db, "images_backfill", 20);
      failJob(db, job2.id, new Error("Network timeout"));

      const list = listRecentJobs(db, 10);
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
      const job = createJob(db, "price_sync", 25);
      updateJobProgress(db, job.id, 4, 25);

      expect(isJobCancelled(db, job.id)).toBe(false);
      const cancelled = cancelJob(db, job.id, "waxly-test-user");
      expect(cancelled?.status).toBe("cancelled");
      expect(isJobCancelled(db, job.id)).toBe(true);

      // Subsequent progress/completion writes must not overwrite cancelled state
      updateJobProgress(db, job.id, 10, 25);
      completeJob(db, job.id, { updated: 10 });
      failJob(db, job.id, new Error("late error"));

      const list = listRecentJobs(db, 10, "waxly-test-user");
      expect(list[0]?.status).toBe("cancelled");
      expect(list[0]?.progress).toBe(4);
      // Cancelling an already-cancelled job returns null
      expect(cancelJob(db, job.id, "waxly-test-user")).toBeNull();
    } finally {
      sqlite.close();
    }
  });
});

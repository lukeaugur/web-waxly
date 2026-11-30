import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { ensureTestUser } from "@/db/seed";
import {
  completeJob,
  createJob,
  failJob,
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

      const job2 = createJob(db, "clip_preindex", 20);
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
});

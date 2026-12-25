import { describe, expect, it, vi } from "vitest";
import { runBackgroundJob } from "../pollJob";

describe("runBackgroundJob", () => {
  it("enqueues a job and polls until completed", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            job: {
              id: "job-1",
              type: "images_backfill",
              status: "pending",
              progress: 0,
              total: 0,
              resultJson: "{}",
              error: null,
            },
          }),
          { status: 202 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            jobs: [
              {
                id: "job-1",
                type: "images_backfill",
                status: "running",
                progress: 1,
                total: 2,
                resultJson: "{}",
                error: null,
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            jobs: [
              {
                id: "job-1",
                type: "images_backfill",
                status: "completed",
                progress: 2,
                total: 2,
                resultJson: JSON.stringify({ indexed: 2, remaining: 0 }),
                error: null,
              },
            ],
          }),
          { status: 200 }
        )
      );

    vi.stubGlobal("fetch", fetchMock);
    const result = await runBackgroundJob<{ indexed: number; remaining: number }>(
      "images_backfill",
      { limit: 10 },
      { pollIntervalMs: 5 }
    );

    expect(result).toEqual({ indexed: 2, remaining: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    vi.unstubAllGlobals();
  });
});

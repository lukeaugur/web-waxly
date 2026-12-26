import { safeJsonParse } from "@/lib/format";

export interface BackgroundJobRecord {
  id: string;
  type: "price_sync" | "images_backfill";
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  progress: number;
  total: number;
  resultJson: string;
  error: string | null;
}

/**
 * Enqueues a background job via `POST /api/jobs` and polls `GET /api/jobs`
 * until it completes or fails, returning the parsed JSON result.
 */
export async function runBackgroundJob<TResult = Record<string, unknown>>(
  type: "price_sync" | "images_backfill",
  payload: Record<string, unknown> = {},
  options: {
    pollIntervalMs?: number;
    timeoutMs?: number;
    onProgress?: (job: BackgroundJobRecord) => void;
  } = {}
): Promise<TResult> {
  const pollIntervalMs = options.pollIntervalMs ?? 600;
  const timeoutMs = options.timeoutMs ?? 120_000;

  const startRes = await fetch("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, ...payload }),
    signal: AbortSignal.timeout(10_000),
  });
  const startData = (await startRes.json()) as { job?: BackgroundJobRecord; error?: string };
  if (!startRes.ok || !startData.job) {
    throw new Error(startData.error || `Failed to enqueue ${type} job`);
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("waxly:jobs-updated"));
  }

  const jobId = startData.job.id;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollIntervalMs));
    let listRes: Response;
    try {
      listRes = await fetch("/api/jobs", {
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      continue;
    }
    if (!listRes.ok) continue;
    let listData: { jobs?: BackgroundJobRecord[] };
    try {
      listData = (await listRes.json()) as { jobs?: BackgroundJobRecord[] };
    } catch {
      continue;
    }
    const current = listData.jobs?.find((j) => j.id === jobId);
    if (!current) continue;
    options.onProgress?.(current);

    if (current.status === "completed") {
      return safeJsonParse<TResult>(current.resultJson || "{}", {} as TResult);
    }
    if (current.status === "failed") {
      throw new Error(current.error || `${type} job failed`);
    }
    if (current.status === "cancelled") {
      throw new Error(`${type} job cancelled`);
    }
  }

  throw new Error(`${type} job timed out`);
}

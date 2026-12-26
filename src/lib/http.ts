export const DEFAULT_UPSTREAM_TIMEOUT_MS = 8_000;

export type FetchWithTimeoutOptions = RequestInit & {
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  next?: { revalidate?: number | false; tags?: string[] };
};

/**
 * Executes `fetch` (or an injected `fetchFn`) with a bounded `AbortSignal.timeout`.
 * Combines any caller-provided `signal` via `AbortSignal.any` so neither hangs.
 */
export function fetchWithTimeout(
  url: string | URL,
  options: FetchWithTimeoutOptions = {}
): Promise<Response> {
  const {
    timeoutMs = DEFAULT_UPSTREAM_TIMEOUT_MS,
    fetchFn = fetch,
    signal,
    ...rest
  } = options;

  const safeTimeoutMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.floor(timeoutMs)
      : DEFAULT_UPSTREAM_TIMEOUT_MS;
  const timeoutSignal = AbortSignal.timeout(safeTimeoutMs);
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  return fetchFn(url, {
    ...rest,
    signal: combinedSignal,
  });
}

/** Parses a fetch Response as JSON, returning null if the body is invalid or non-object JSON. */
export async function readJsonSafe<T = unknown>(res: Response): Promise<T | null> {
  try {
    const parsed: unknown = await res.json();
    return parsed !== null && typeof parsed === "object" ? (parsed as T) : null;
  } catch {
    return null;
  }
}

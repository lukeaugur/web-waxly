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

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  return fetchFn(url, {
    ...rest,
    signal: combinedSignal,
  });
}

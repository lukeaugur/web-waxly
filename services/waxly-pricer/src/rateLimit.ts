const lastRequestByHost = new Map<string, number>();

/**
 * Polite per-host rate limiter so scraping adapters never burst upstream sites.
 */
export async function waitForHostSlot(urlStr: string, minDelayMs = 1500): Promise<void> {
  let host = "default";
  try {
    host = new URL(urlStr).hostname || "default";
  } catch {
    host = "default";
  }

  const prev = lastRequestByHost.get(host) ?? 0;
  const elapsed = Date.now() - prev;
  if (elapsed < minDelayMs) {
    await new Promise((resolve) => setTimeout(resolve, minDelayMs - elapsed));
  }
  lastRequestByHost.set(host, Date.now());
}

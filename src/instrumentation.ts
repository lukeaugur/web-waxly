export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // Avoid duplicate timers across HMR reloads in dev
  const globalForSync = globalThis as typeof globalThis & {
    __waxlyDailySyncStarted?: boolean;
  };
  if (globalForSync.__waxlyDailySyncStarted) {
    return;
  }
  globalForSync.__waxlyDailySyncStarted = true;

  const CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check hourly
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  const maybeRunSync = async () => {
    try {
      const { getDb } = await import("@/db");
      const { user } = await import("@/db/schema");
      const { createJob, updateJobProgress, completeJob, failJob } = await import("@/lib/jobQueue");
      const { getEffectiveSetting } = await import("@/lib/settings");
      const { runDailyPriceSync } = await import("@/lib/priceSync");

      const db = getDb();
      const enabled = getEffectiveSetting(db, "daily_price_sync_enabled").value;
      if (enabled !== "true") return;

      const lastAtRaw = getEffectiveSetting(db, "last_price_sync_at").value;
      const lastSummary = getEffectiveSetting(db, "last_price_sync_summary").value;
      const hasQueued = /\(\d+\s+queued\)/.test(lastSummary);
      const lastAtMs = lastAtRaw ? Date.parse(lastAtRaw) : 0;
      if (!hasQueued && Number.isFinite(lastAtMs) && lastAtMs > 0 && Date.now() - lastAtMs < ONE_DAY_MS) {
        return;
      }

      const users = db.select({ id: user.id }).from(user).all();
      for (const u of users) {
        const job = createJob(db, "price_sync", 0, u.id);
        try {
          const summary = await runDailyPriceSync(db, {
            userId: u.id,
            force: false,
            onProgress: (checked, total) => {
              updateJobProgress(db, job.id, checked, total);
            },
          });
          completeJob(db, job.id, summary);
        } catch (syncError) {
          failJob(db, job.id, syncError);
        }
      }
    } catch (error) {
      const { logger } = await import("@/lib/logger");
      logger.error("instrumentation", "Daily price sync failed", error);
    }
  };

  // Run an initial check 30s after server boot, then hourly
  const bootTimer = setTimeout(() => {
    void maybeRunSync();
  }, 30_000);
  bootTimer.unref?.();

  const syncIntervalHandle = setInterval(() => {
    void maybeRunSync();
  }, CHECK_INTERVAL_MS);
  syncIntervalHandle.unref?.();
}

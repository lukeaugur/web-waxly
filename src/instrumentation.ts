export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // Avoid duplicate timers across HMR reloads in dev
  const globalForSync = globalThis as typeof globalThis & {
    __waxlyDailySyncStarted?: boolean;
    __waxlyDailySyncRunning?: boolean;
  };
  if (globalForSync.__waxlyDailySyncStarted) {
    return;
  }
  globalForSync.__waxlyDailySyncStarted = true;

  const CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check hourly
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  const shouldSyncUser = (
    enabled: string,
    lastAtRaw: string,
    lastSummary: string,
    nowMs: number
  ) => {
    if (enabled !== "true") return false;
    const hasQueued = /\(\d+\s+queued\)/.test(lastSummary);
    const lastAtMs = lastAtRaw ? Date.parse(lastAtRaw) : 0;
    return (
      hasQueued || !Number.isFinite(lastAtMs) || lastAtMs <= 0 || nowMs - lastAtMs >= ONE_DAY_MS
    );
  };

  const maybeRunSync = async () => {
    if (globalForSync.__waxlyDailySyncRunning) return;
    globalForSync.__waxlyDailySyncRunning = true;

    try {
      const { getDb } = await import("@/db");
      const { user } = await import("@/db/schema");
      const {
        createJob,
        updateJobProgress,
        completeJob,
        failJob,
        isJobCancelled,
        recoverStaleJobs,
        pruneOldJobs,
      } = await import("@/lib/jobQueue");
      const { getEffectiveSetting } = await import("@/lib/settings");
      const { runDailyPriceSync } = await import("@/lib/priceSync");

      const db = getDb();
      const nowMs = Date.now();
      recoverStaleJobs(db, undefined, nowMs);

      const users = db.select({ id: user.id }).from(user).all();
      for (const u of users) {
        const enabled = getEffectiveSetting(db, "daily_price_sync_enabled", u.id).value;
        const lastAtRaw = getEffectiveSetting(db, "last_price_sync_at", u.id).value;
        const lastSummary = getEffectiveSetting(db, "last_price_sync_summary", u.id).value;
        if (!shouldSyncUser(enabled, lastAtRaw, lastSummary, nowMs)) continue;

        const job = createJob(db, "price_sync", 0, u.id);
        try {
          const summary = await runDailyPriceSync(db, {
            userId: u.id,
            force: false,
            shouldCancel: () => isJobCancelled(db, job.id),
            onProgress: (checked, total) => {
              updateJobProgress(db, job.id, checked, total);
            },
          });
          completeJob(db, job.id, summary);
          pruneOldJobs(db, u.id, 50);
        } catch (syncError) {
          failJob(db, job.id, syncError);
        }
      }
    } catch (error) {
      const { logger } = await import("@/lib/logger");
      logger.error("instrumentation", "Daily price sync failed", error);
    } finally {
      globalForSync.__waxlyDailySyncRunning = false;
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

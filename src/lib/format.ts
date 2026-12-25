/** Formats a UTC timestamp in ms (or now) as `YYYY-MM-DD`. */
export function toUtcDateKey(timestampMs: number = Date.now()): string {
  return new Date(timestampMs).toISOString().slice(0, 10);
}

/** Builds an id-to-name lookup map from collection rows. */
export function buildCollectionNameMap(
  rows: ReadonlyArray<{ id: string; name: string }>
): Record<string, string> {
  const byId: Record<string, string> = {};
  for (const row of rows) {
    byId[row.id] = row.name;
  }
  return byId;
}

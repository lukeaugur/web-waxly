export const FEATURE_USAGE_SETTING_KEY = "feature_usage_counts";

export const TRACKED_FEATURES = [
  "card_add_manual",
  "card_scan_webcam",
  "csv_import",
  "price_sync",
  "sale_logged",
  "inline_qty_edit",
  "inline_cost_edit",
] as const;

export type TrackedFeature = (typeof TRACKED_FEATURES)[number];

export const TRACKED_FEATURE_LABELS: Record<TrackedFeature, string> = {
  card_add_manual: "Manual / Catalog Add",
  card_scan_webcam: "Webcam / AI Scanner",
  csv_import: "CSV Import",
  price_sync: "Automated Price Sync",
  sale_logged: "Sales Logged",
  inline_qty_edit: "Inline Quantity Edits",
  inline_cost_edit: "Inline Cost Edits",
};

export type FeatureUsageCounts = Record<TrackedFeature, number>;

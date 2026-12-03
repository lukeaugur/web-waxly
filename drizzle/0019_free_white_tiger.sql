CREATE TABLE `catalog_price_cache` (
	`cache_key` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`market_value_cents` integer NOT NULL,
	`sample_count` integer DEFAULT 1 NOT NULL,
	`confidence` text DEFAULT 'high' NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `catalog_price_cache_fetched_idx` ON `catalog_price_cache` (`fetched_at`);--> statement-breakpoint
ALTER TABLE `cards` ADD `price_confidence` text;--> statement-breakpoint
ALTER TABLE `cards` ADD `price_sample_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `cards` ADD `ath_cents` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `cards` ADD `prev_30d_cents` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `price_snapshots` ADD `sample_count` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `price_snapshots` ADD `confidence` text DEFAULT 'high' NOT NULL;--> statement-breakpoint
ALTER TABLE `price_snapshots` ADD `granularity` text DEFAULT 'daily' NOT NULL;--> statement-breakpoint
CREATE INDEX `price_snapshots_granularity_recorded_idx` ON `price_snapshots` (`granularity`,`recorded_at`);
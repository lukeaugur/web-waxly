ALTER TABLE `cards` ADD `cost_basis_source` text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE `cards` ADD `listed_price_cents` integer DEFAULT 0 NOT NULL;
ALTER TABLE `catalog_cards` ADD `subset` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_cards` ADD `parallel_options` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_sets` ADD `brand` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_sets` ADD `era_or_series` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_sets` ADD `set_type` text DEFAULT 'expansion' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_sets` ADD `parent_set_code` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_sets` ADD `is_digital_only` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `catalog_sets_cat_year_idx` ON `catalog_sets` (`category`,`release_year`);
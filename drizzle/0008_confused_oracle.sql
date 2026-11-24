CREATE TABLE `catalog_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`set_id` text NOT NULL,
	`category` text NOT NULL,
	`name` text NOT NULL,
	`card_number` text DEFAULT '' NOT NULL,
	`year` integer,
	`rarity` text DEFAULT '' NOT NULL,
	`finish_options` text DEFAULT '[]' NOT NULL,
	`image_url` text,
	`market_value_cents` integer DEFAULT 0 NOT NULL,
	`external_id` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`set_id`) REFERENCES `catalog_sets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `catalog_cards_set_name_idx` ON `catalog_cards` (`set_id`,`name`);--> statement-breakpoint
CREATE INDEX `catalog_cards_set_num_idx` ON `catalog_cards` (`set_id`,`card_number`);--> statement-breakpoint
CREATE INDEX `catalog_cards_cat_name_idx` ON `catalog_cards` (`category`,`name`);--> statement-breakpoint
CREATE TABLE `catalog_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`set_code` text NOT NULL,
	`name` text NOT NULL,
	`release_year` integer,
	`card_count` integer DEFAULT 0 NOT NULL,
	`installed` integer DEFAULT false NOT NULL,
	`is_custom` integer DEFAULT false NOT NULL,
	`last_synced_at` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `catalog_sets_cat_code_uidx` ON `catalog_sets` (`category`,`set_code`);--> statement-breakpoint
CREATE INDEX `catalog_sets_cat_name_idx` ON `catalog_sets` (`category`,`name`);
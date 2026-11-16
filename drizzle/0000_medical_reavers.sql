CREATE TABLE `cards` (
	`id` text PRIMARY KEY NOT NULL,
	`collection_id` text,
	`category` text NOT NULL,
	`name` text NOT NULL,
	`set_name` text DEFAULT '' NOT NULL,
	`card_number` text DEFAULT '' NOT NULL,
	`year` integer,
	`condition` text DEFAULT 'NM' NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`cost_basis_cents` integer DEFAULT 0 NOT NULL,
	`market_value_cents` integer DEFAULT 0 NOT NULL,
	`attributes` text DEFAULT '{}' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `cards_category_idx` ON `cards` (`category`);--> statement-breakpoint
CREATE INDEX `cards_collection_idx` ON `cards` (`collection_id`);--> statement-breakpoint
CREATE INDEX `cards_updated_idx` ON `cards` (`updated_at`);--> statement-breakpoint
CREATE TABLE `collections` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'binder' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `price_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`card_id` text NOT NULL,
	`market_value_cents` integer NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`recorded_at` integer NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `cards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `price_snapshots_card_idx` ON `price_snapshots` (`card_id`);
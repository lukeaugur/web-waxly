DELETE FROM `cards` WHERE `user_id` IS NULL;--> statement-breakpoint
DELETE FROM `collections` WHERE `user_id` IS NULL;--> statement-breakpoint
DELETE FROM `jobs` WHERE `user_id` IS NULL;--> statement-breakpoint
DELETE FROM `sales` WHERE `user_id` IS NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`collection_id` text,
	`category` text NOT NULL,
	`name` text NOT NULL,
	`set_name` text DEFAULT '' NOT NULL,
	`card_number` text DEFAULT '' NOT NULL,
	`year` integer,
	`condition` text DEFAULT 'NM' NOT NULL,
	`status` text DEFAULT 'vaulted' NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`cost_basis_cents` integer DEFAULT 0 NOT NULL,
	`market_value_cents` integer DEFAULT 0 NOT NULL,
	`price_locked` integer DEFAULT false NOT NULL,
	`last_price_sync_at` integer,
	`last_price_sync_status` text,
	`attributes` text DEFAULT '{}' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_cards`("id", "user_id", "collection_id", "category", "name", "set_name", "card_number", "year", "condition", "status", "quantity", "cost_basis_cents", "market_value_cents", "price_locked", "last_price_sync_at", "last_price_sync_status", "attributes", "notes", "created_at", "updated_at") SELECT "id", "user_id", "collection_id", "category", "name", "set_name", "card_number", "year", "condition", "status", "quantity", "cost_basis_cents", "market_value_cents", "price_locked", "last_price_sync_at", "last_price_sync_status", "attributes", "notes", "created_at", "updated_at" FROM `cards`;--> statement-breakpoint
DROP TABLE `cards`;--> statement-breakpoint
ALTER TABLE `__new_cards` RENAME TO `cards`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `cards_user_idx` ON `cards` (`user_id`);--> statement-breakpoint
CREATE INDEX `cards_category_idx` ON `cards` (`category`);--> statement-breakpoint
CREATE INDEX `cards_collection_idx` ON `cards` (`collection_id`);--> statement-breakpoint
CREATE INDEX `cards_updated_idx` ON `cards` (`updated_at`);--> statement-breakpoint
CREATE INDEX `cards_status_idx` ON `cards` (`status`);--> statement-breakpoint
CREATE INDEX `cards_user_status_updated_idx` ON `cards` (`user_id`,`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `cards_user_cat_idx` ON `cards` (`user_id`,`category`);--> statement-breakpoint
CREATE TABLE `__new_collections` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'binder' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_collections`("id", "user_id", "name", "type", "description", "created_at") SELECT "id", "user_id", "name", "type", "description", "created_at" FROM `collections`;--> statement-breakpoint
DROP TABLE `collections`;--> statement-breakpoint
ALTER TABLE `__new_collections` RENAME TO `collections`;--> statement-breakpoint
CREATE INDEX `collections_user_idx` ON `collections` (`user_id`);--> statement-breakpoint
CREATE TABLE `__new_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`result_json` text DEFAULT '{}' NOT NULL,
	`error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_jobs`("id", "user_id", "type", "status", "progress", "total", "result_json", "error", "created_at", "updated_at") SELECT "id", "user_id", "type", "status", "progress", "total", "result_json", "error", "created_at", "updated_at" FROM `jobs`;--> statement-breakpoint
DROP TABLE `jobs`;--> statement-breakpoint
ALTER TABLE `__new_jobs` RENAME TO `jobs`;--> statement-breakpoint
CREATE INDEX `jobs_user_idx` ON `jobs` (`user_id`);--> statement-breakpoint
CREATE INDEX `jobs_status_created_idx` ON `jobs` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `__new_sales` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`card_id` text,
	`card_name` text NOT NULL,
	`category` text NOT NULL,
	`set_name` text DEFAULT '' NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`cost_basis_cents` integer DEFAULT 0 NOT NULL,
	`sale_price_cents` integer NOT NULL,
	`fees_cents` integer DEFAULT 0 NOT NULL,
	`shipping_cents` integer DEFAULT 0 NOT NULL,
	`platform` text DEFAULT '' NOT NULL,
	`buy_thesis` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`sold_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_sales`("id", "user_id", "card_id", "card_name", "category", "set_name", "quantity", "cost_basis_cents", "sale_price_cents", "fees_cents", "shipping_cents", "platform", "buy_thesis", "notes", "sold_at") SELECT "id", "user_id", "card_id", "card_name", "category", "set_name", "quantity", "cost_basis_cents", "sale_price_cents", "fees_cents", "shipping_cents", "platform", "buy_thesis", "notes", "sold_at" FROM `sales`;--> statement-breakpoint
DROP TABLE `sales`;--> statement-breakpoint
ALTER TABLE `__new_sales` RENAME TO `sales`;--> statement-breakpoint
CREATE INDEX `sales_user_idx` ON `sales` (`user_id`);--> statement-breakpoint
CREATE INDEX `sales_sold_at_idx` ON `sales` (`sold_at`);
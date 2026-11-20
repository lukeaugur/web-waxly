CREATE TABLE `sales` (
	`id` text PRIMARY KEY NOT NULL,
	`card_id` text,
	`card_name` text NOT NULL,
	`category` text NOT NULL,
	`set_name` text DEFAULT '' NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`cost_basis_cents` integer DEFAULT 0 NOT NULL,
	`sale_price_cents` integer NOT NULL,
	`platform` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`sold_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sales_sold_at_idx` ON `sales` (`sold_at`);--> statement-breakpoint
ALTER TABLE `cards` ADD `status` text DEFAULT 'vaulted' NOT NULL;--> statement-breakpoint
CREATE INDEX `cards_status_idx` ON `cards` (`status`);
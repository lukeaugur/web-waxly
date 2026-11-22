ALTER TABLE `cards` ADD `price_locked` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `sales` ADD `fees_cents` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sales` ADD `shipping_cents` integer DEFAULT 0 NOT NULL;
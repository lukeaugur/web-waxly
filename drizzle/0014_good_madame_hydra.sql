CREATE INDEX `cards_user_status_updated_idx` ON `cards` (`user_id`,`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `cards_user_cat_idx` ON `cards` (`user_id`,`category`);
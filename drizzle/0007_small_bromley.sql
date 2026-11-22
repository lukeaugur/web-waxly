CREATE TABLE `portfolio_daily_snapshots` (
	`date` text PRIMARY KEY NOT NULL,
	`timestamp` integer NOT NULL,
	`market_value_cents` integer NOT NULL,
	`cost_basis_cents` integer NOT NULL,
	`card_count` integer NOT NULL,
	`updated_at` integer NOT NULL
);

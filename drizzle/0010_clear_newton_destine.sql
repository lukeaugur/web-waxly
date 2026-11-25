CREATE TABLE `catalog_card_embeddings` (
	`card_id` text PRIMARY KEY NOT NULL,
	`model_id` text NOT NULL,
	`embedding_json` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `catalog_cards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `catalog_card_embeddings_model_idx` ON `catalog_card_embeddings` (`model_id`);
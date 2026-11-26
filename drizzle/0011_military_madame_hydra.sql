PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_catalog_card_embeddings` (
	`card_id` text PRIMARY KEY NOT NULL,
	`model_id` text NOT NULL,
	`embedding_json` text DEFAULT '' NOT NULL,
	`embedding_blob` blob,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `catalog_cards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_catalog_card_embeddings`("card_id", "model_id", "embedding_json", "embedding_blob", "updated_at") SELECT "card_id", "model_id", "embedding_json", NULL, "updated_at" FROM `catalog_card_embeddings`;--> statement-breakpoint
DROP TABLE `catalog_card_embeddings`;--> statement-breakpoint
ALTER TABLE `__new_catalog_card_embeddings` RENAME TO `catalog_card_embeddings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `catalog_card_embeddings_model_idx` ON `catalog_card_embeddings` (`model_id`);
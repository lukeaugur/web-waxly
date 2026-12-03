ALTER TABLE `cards` ADD `image_url` text;--> statement-breakpoint
ALTER TABLE `cards` ADD `grade_company` text;--> statement-breakpoint
ALTER TABLE `cards` ADD `grade_value` text;--> statement-breakpoint
ALTER TABLE `cards` ADD `cert_number` text;--> statement-breakpoint
ALTER TABLE `cards` ADD `buy_thesis` text;--> statement-breakpoint
CREATE INDEX `cards_grade_idx` ON `cards` (`user_id`,`grade_company`,`grade_value`);--> statement-breakpoint
CREATE INDEX `cards_cert_idx` ON `cards` (`cert_number`);--> statement-breakpoint
CREATE INDEX `cards_thesis_idx` ON `cards` (`user_id`,`buy_thesis`);--> statement-breakpoint
UPDATE `cards` SET
  `image_url` = NULLIF(json_extract(`attributes`, '$.imageUrl'), ''),
  `grade_company` = NULLIF(json_extract(`attributes`, '$.gradeCompany'), ''),
  `grade_value` = NULLIF(json_extract(`attributes`, '$.gradeValue'), ''),
  `cert_number` = NULLIF(json_extract(`attributes`, '$.certNumber'), ''),
  `buy_thesis` = NULLIF(json_extract(`attributes`, '$.buyThesis'), '')
WHERE json_valid(`attributes`);
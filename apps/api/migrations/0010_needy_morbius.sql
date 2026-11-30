ALTER TABLE `sleep_record` ADD `source_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `sleep_record_source_id_unique` ON `sleep_record` (`source_id`);
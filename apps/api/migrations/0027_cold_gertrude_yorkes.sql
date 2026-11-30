CREATE TABLE `record_photo` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`record_kind` text NOT NULL,
	`record_id` text NOT NULL,
	`object_key` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `record_photo_object_key_unique` ON `record_photo` (`object_key`);--> statement-breakpoint
CREATE INDEX `record_photo_record_idx` ON `record_photo` (`user_id`,`record_kind`,`record_id`);
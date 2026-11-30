CREATE TABLE `sleep_record` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`slept_at` text NOT NULL,
	`woke_at` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "sleep_record_time_check" CHECK("sleep_record"."woke_at" > "sleep_record"."slept_at")
);
--> statement-breakpoint
CREATE INDEX `sleep_record_user_date_idx` ON `sleep_record` (`user_id`,`slept_at`);
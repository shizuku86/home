CREATE TABLE `sleep_setting` (
	`user_id` text PRIMARY KEY NOT NULL,
	`day_start_hour` integer DEFAULT 5 NOT NULL,
	`prompt` integer DEFAULT true NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "sleep_setting_hour_check" CHECK("sleep_setting"."day_start_hour" BETWEEN 0 AND 23)
);

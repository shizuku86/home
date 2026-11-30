PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_sleep_record` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`slept_at` text,
	`woke_at` text,
	`source_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "sleep_record_time_check" CHECK(("__new_sleep_record"."slept_at" IS NOT NULL OR "__new_sleep_record"."woke_at" IS NOT NULL) AND ("__new_sleep_record"."slept_at" IS NULL OR "__new_sleep_record"."woke_at" IS NULL OR "__new_sleep_record"."woke_at" > "__new_sleep_record"."slept_at"))
);
--> statement-breakpoint
INSERT INTO `__new_sleep_record`("id", "user_id", "slept_at", "woke_at", "source_id", "created_at", "updated_at") SELECT "id", "user_id", "slept_at", "woke_at", "source_id", "created_at", "updated_at" FROM `sleep_record`;--> statement-breakpoint
DROP TABLE `sleep_record`;--> statement-breakpoint
ALTER TABLE `__new_sleep_record` RENAME TO `sleep_record`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `sleep_record_source_id_unique` ON `sleep_record` (`source_id`);--> statement-breakpoint
CREATE INDEX `sleep_record_user_date_idx` ON `sleep_record` (`user_id`,`slept_at`);
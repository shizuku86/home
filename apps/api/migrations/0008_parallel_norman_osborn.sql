CREATE TABLE `cooking_record` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`content` text NOT NULL,
	`amount` integer NOT NULL,
	`recorded_on` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`recipe` text NOT NULL,
	`times_eaten` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "cooking_record_amount_check" CHECK("cooking_record"."amount" >= 0 AND "cooking_record"."amount" <= 100000000),
	CONSTRAINT "cooking_record_times_check" CHECK("cooking_record"."times_eaten" >= 0 AND "cooking_record"."times_eaten" <= 100000)
);
--> statement-breakpoint
CREATE INDEX `cooking_record_user_date_idx` ON `cooking_record` (`user_id`,`recorded_on`);--> statement-breakpoint
CREATE TABLE `meal_record` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`content` text NOT NULL,
	`amount` integer NOT NULL,
	`recorded_on` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "meal_record_amount_check" CHECK("meal_record"."amount" >= 0 AND "meal_record"."amount" <= 100000000)
);
--> statement-breakpoint
CREATE INDEX `meal_record_user_date_idx` ON `meal_record` (`user_id`,`recorded_on`);
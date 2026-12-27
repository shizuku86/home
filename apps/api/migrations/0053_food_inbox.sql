CREATE TABLE `inbox_item` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`key_version` integer NOT NULL,
	`sealed` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `inbox_item_user_idx` ON `inbox_item` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `inbox_token` (
	`user_id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inbox_token_hash_unique` ON `inbox_token` (`token_hash`);
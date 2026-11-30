CREATE TABLE `release_item` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`watch_id` text,
	`isbn13` text NOT NULL,
	`title` text NOT NULL,
	`authors` text,
	`publisher` text,
	`published_date` text,
	`cover_image_url` text,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`watch_id`) REFERENCES `release_watch`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `release_item_user_isbn_unique` ON `release_item` (`user_id`,`isbn13`);--> statement-breakpoint
CREATE INDEX `release_item_user_status_idx` ON `release_item` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `release_watch` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`query` text NOT NULL,
	`origin` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_checked_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `release_watch_user_kind_query_unique` ON `release_watch` (`user_id`,`kind`,`query`);--> statement-breakpoint
CREATE INDEX `release_watch_user_idx` ON `release_watch` (`user_id`);
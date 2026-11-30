CREATE TABLE `book` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`isbn13` text,
	`title` text NOT NULL,
	`subtitle` text,
	`publisher` text,
	`published_date` text,
	`description` text,
	`cover_image_url` text,
	`metadata_source` text DEFAULT 'manual' NOT NULL,
	`metadata_source_id` text,
	`metadata_updated_at` integer,
	`amazon_url` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `book_user_isbn13_unique` ON `book` (`user_id`,`isbn13`);--> statement-breakpoint
CREATE INDEX `book_user_title_idx` ON `book` (`user_id`,`title`);--> statement-breakpoint
CREATE TABLE `book_author` (
	`book_id` text NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	`role` text,
	PRIMARY KEY(`book_id`, `position`),
	FOREIGN KEY (`book_id`) REFERENCES `book`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `book_author_name_idx` ON `book_author` (`name`);--> statement-breakpoint
CREATE TABLE `book_copy` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`location_id` text,
	`format` text DEFAULT 'paper' NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'owned' NOT NULL,
	`acquired_date` text,
	`notes` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `book`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`location_id`) REFERENCES `library_location`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `book_copy_book_idx` ON `book_copy` (`book_id`);--> statement-breakpoint
CREATE INDEX `book_copy_location_idx` ON `book_copy` (`location_id`);--> statement-breakpoint
CREATE TABLE `library_location` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `library_location_user_name_unique` ON `library_location` (`user_id`,`name`);--> statement-breakpoint
CREATE INDEX `library_location_user_idx` ON `library_location` (`user_id`);
CREATE TABLE `book_tag` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `book_tag_user_name_unique` ON `book_tag` (`user_id`,`name`);--> statement-breakpoint
CREATE INDEX `book_tag_user_idx` ON `book_tag` (`user_id`);--> statement-breakpoint
CREATE TABLE `book_tag_assignment` (
	`book_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`book_id`, `tag_id`),
	FOREIGN KEY (`book_id`) REFERENCES `book`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `book_tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `book_tag_assignment_tag_idx` ON `book_tag_assignment` (`tag_id`);--> statement-breakpoint
INSERT INTO `book_tag` (`id`, `user_id`, `name`)
SELECT lower(hex(randomblob(16))), `user_id`, trim(`category`)
FROM `book`
WHERE `category` IS NOT NULL AND trim(`category`) != ''
GROUP BY `user_id`, trim(`category`);--> statement-breakpoint
INSERT INTO `book_tag_assignment` (`book_id`, `tag_id`)
SELECT b.`id`, t.`id`
FROM `book` b
INNER JOIN `book_tag` t
  ON t.`user_id` = b.`user_id` AND t.`name` = trim(b.`category`)
WHERE b.`category` IS NOT NULL AND trim(b.`category`) != '';

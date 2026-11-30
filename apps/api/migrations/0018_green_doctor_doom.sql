ALTER TABLE `book` ADD `genres` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
UPDATE `book` SET `genres` = json_array(`genre`) WHERE `genre` IS NOT NULL;

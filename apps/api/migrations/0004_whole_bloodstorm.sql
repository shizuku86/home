ALTER TABLE `book` ADD `language` text DEFAULT 'ja' NOT NULL;--> statement-breakpoint
ALTER TABLE `book` ADD `category` text;--> statement-breakpoint
ALTER TABLE `book` ADD `edition` text;
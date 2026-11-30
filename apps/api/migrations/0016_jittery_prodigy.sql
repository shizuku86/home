ALTER TABLE `book` ADD `rating_tenths` integer;--> statement-breakpoint
UPDATE `book` SET `rating_tenths` = `rating` * 10 WHERE `rating` BETWEEN 1 AND 5;

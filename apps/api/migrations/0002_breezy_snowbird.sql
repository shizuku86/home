ALTER TABLE `book` ADD `price_code` text;--> statement-breakpoint
ALTER TABLE `book` ADD `c_code` text;--> statement-breakpoint
ALTER TABLE `book` ADD `list_price_ex_tax` integer;--> statement-breakpoint
ALTER TABLE `book_copy` ADD `acquisition_condition` text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE `book_copy` ADD `purchase_price` integer;
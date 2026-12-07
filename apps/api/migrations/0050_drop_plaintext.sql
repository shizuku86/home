-- The records before end-to-end encryption, and what moved them out
-- (all moved: docs/e2ee-design.md). Rows that point at others go first.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
DROP TABLE `book_tag_assignment`;--> statement-breakpoint
DROP TABLE `book_author`;--> statement-breakpoint
DROP TABLE `book_copy`;--> statement-breakpoint
DROP TABLE `book`;--> statement-breakpoint
DROP TABLE `book_series`;--> statement-breakpoint
DROP TABLE `book_tag`;--> statement-breakpoint
DROP TABLE `library_location`;--> statement-breakpoint
DROP TABLE `library_revision`;--> statement-breakpoint
DROP TABLE `library_sealed`;--> statement-breakpoint
DROP TABLE `tracked_item`;--> statement-breakpoint
DROP TABLE IF EXISTS `items_revision`;--> statement-breakpoint
DROP TABLE IF EXISTS `items_sealed`;--> statement-breakpoint
DROP TABLE `record_photo`;--> statement-breakpoint
DROP TABLE `cooking_record`;--> statement-breakpoint
DROP TABLE `meal_record`;--> statement-breakpoint
DROP TABLE IF EXISTS `food_revision`;--> statement-breakpoint
DROP TABLE IF EXISTS `food_sealed`;--> statement-breakpoint
DROP TABLE `sleep_setting`;--> statement-breakpoint
DROP TABLE `sleep_record`;--> statement-breakpoint
DROP TABLE IF EXISTS `sleep_revision`;--> statement-breakpoint
DROP TABLE `sleep_sealed`;--> statement-breakpoint
DROP TABLE `login_derived`;

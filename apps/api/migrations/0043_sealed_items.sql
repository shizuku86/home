-- Items (日用品・食品) moved to encrypted storage (docs/e2ee-design.md
-- stage 8): where they went, and a revision raised by every change to them
-- in the same transaction (triggers), so the move records itself only when
-- nothing changed since it read them.
CREATE TABLE `items_sealed` (
	`user_id` text PRIMARY KEY NOT NULL,
	`audience_id` text NOT NULL,
	`sealed_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- No foreign key: deleting a user deletes their items, which raises this.
CREATE TABLE `items_revision` (
	`user_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `items_revision` (`user_id`, `revision`)
	SELECT DISTINCT `user_id`, 1 FROM `tracked_item`;
--> statement-breakpoint
CREATE TRIGGER `tracked_item_items_revision_insert` AFTER INSERT ON `tracked_item`
BEGIN
	INSERT OR IGNORE INTO `items_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `items_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `tracked_item_items_revision_update` AFTER UPDATE ON `tracked_item`
BEGIN
	INSERT OR IGNORE INTO `items_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `items_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
	INSERT OR IGNORE INTO `items_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `items_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `tracked_item_items_revision_delete` AFTER DELETE ON `tracked_item`
BEGIN
	INSERT OR IGNORE INTO `items_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `items_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
END;

-- Meal and cooking records and their photos, moved to encrypted storage
-- (docs/e2ee-design.md stage 7): where they went, a revision raised by
-- every change to them in the same transaction (triggers), so the move
-- records itself only when nothing changed since it read them, and the
-- encrypted photos (R2, under blobs/<owner>/<id>), whose bytes the server
-- cannot read.
CREATE TABLE `food_sealed` (
	`user_id` text PRIMARY KEY NOT NULL,
	`audience_id` text NOT NULL,
	`sealed_at` integer NOT NULL,
	-- 1 once the plaintext images in R2 are deleted too (food-sealed.ts).
	`images_purged` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- No foreign key: deleting a user deletes their records, which raises this.
CREATE TABLE `food_revision` (
	`user_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `food_revision` (`user_id`, `revision`)
	SELECT `user_id`, 1 FROM (
		SELECT `user_id` FROM `meal_record` UNION
		SELECT `user_id` FROM `cooking_record` UNION
		SELECT `user_id` FROM `record_photo`);
--> statement-breakpoint
CREATE TABLE `sealed_blob` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`size` integer NOT NULL,
	-- SHA-256 of the bytes, hex: part of the R2 key, so bytes are never replaced.
	`digest` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sealed_blob_owner_idx` ON `sealed_blob` (`owner_id`);
--> statement-breakpoint
CREATE TRIGGER `meal_record_food_revision_insert` AFTER INSERT ON `meal_record`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `meal_record_food_revision_update` AFTER UPDATE ON `meal_record`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `meal_record_food_revision_delete` AFTER DELETE ON `meal_record`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `cooking_record_food_revision_insert` AFTER INSERT ON `cooking_record`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `cooking_record_food_revision_update` AFTER UPDATE ON `cooking_record`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `cooking_record_food_revision_delete` AFTER DELETE ON `cooking_record`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `record_photo_food_revision_insert` AFTER INSERT ON `record_photo`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `record_photo_food_revision_update` AFTER UPDATE ON `record_photo`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `record_photo_food_revision_delete` AFTER DELETE ON `record_photo`
BEGIN
	INSERT OR IGNORE INTO `food_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `food_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
END;

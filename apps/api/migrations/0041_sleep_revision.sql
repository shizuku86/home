-- A number raised by every change to a user's sleep records, in the same
-- transaction (triggers): the move to encrypted storage records itself only
-- when it is unchanged since the move read the records (sleep.ts), so no
-- change made meanwhile is lost when the plaintext rows are deleted.
-- No foreign key: deleting a user deletes their records, which raises this.
CREATE TABLE `sleep_revision` (
	`user_id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `sleep_revision` (`user_id`, `revision`)
	SELECT DISTINCT `user_id`, 1 FROM `sleep_record`;
--> statement-breakpoint
CREATE TRIGGER `sleep_record_revision_insert` AFTER INSERT ON `sleep_record`
BEGIN
	INSERT OR IGNORE INTO `sleep_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `sleep_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `sleep_record_revision_update` AFTER UPDATE ON `sleep_record`
BEGIN
	INSERT OR IGNORE INTO `sleep_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `sleep_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
	INSERT OR IGNORE INTO `sleep_revision` (`user_id`, `revision`) VALUES (NEW.`user_id`, 0);
	UPDATE `sleep_revision` SET `revision` = `revision` + 1 WHERE `user_id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `sleep_record_revision_delete` AFTER DELETE ON `sleep_record`
BEGIN
	INSERT OR IGNORE INTO `sleep_revision` (`user_id`, `revision`) VALUES (OLD.`user_id`, 0);
	UPDATE `sleep_revision` SET `revision` = `revision` + 1 WHERE `user_id` = OLD.`user_id`;
END;

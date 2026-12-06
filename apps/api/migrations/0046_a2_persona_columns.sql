-- A2 (docs/accounts-design.md 7.2): keys, follows and audience members
-- belong to personas, and an audience records its persona. The rebuilt
-- tables have no child tables, so dropping the old ones deletes nothing
-- else; D1 keeps foreign keys on, and a row whose ID has no persona stops
-- the migration instead of being lost. `audience` has children
-- (sealed_item, audience_member, owner_index) and is never rebuilt: it
-- gains a column.
CREATE TABLE `__new_user_key` (
	`user_id` text NOT NULL,
	`key_version` integer NOT NULL,
	`signing_public` text NOT NULL,
	`receiving_public` text NOT NULL,
	`certificate_created_at` integer NOT NULL,
	`signature` text NOT NULL,
	`created_at` integer NOT NULL,
	`replaced_at` integer,
	PRIMARY KEY(`user_id`, `key_version`),
	FOREIGN KEY (`user_id`) REFERENCES `persona`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_user_key`("user_id", "key_version", "signing_public", "receiving_public", "certificate_created_at", "signature", "created_at", "replaced_at") SELECT "user_id", "key_version", "signing_public", "receiving_public", "certificate_created_at", "signature", "created_at", "replaced_at" FROM `user_key`;--> statement-breakpoint
DROP TABLE `user_key`;--> statement-breakpoint
ALTER TABLE `__new_user_key` RENAME TO `user_key`;--> statement-breakpoint
CREATE TABLE `__new_audience_member` (
	`audience_id` text NOT NULL,
	`epoch` integer NOT NULL,
	`member_id` text NOT NULL,
	`wrapped_key` text NOT NULL,
	`signature` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`audience_id`, `epoch`, `member_id`),
	FOREIGN KEY (`audience_id`) REFERENCES `audience`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `persona`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_audience_member`("audience_id", "epoch", "member_id", "wrapped_key", "signature", "created_at") SELECT "audience_id", "epoch", "member_id", "wrapped_key", "signature", "created_at" FROM `audience_member`;--> statement-breakpoint
DROP TABLE `audience_member`;--> statement-breakpoint
ALTER TABLE `__new_audience_member` RENAME TO `audience_member`;--> statement-breakpoint
CREATE INDEX `audience_member_member_idx` ON `audience_member` (`member_id`);--> statement-breakpoint
CREATE TABLE `__new_follow` (
	`follower_id` text NOT NULL,
	`followee_id` text NOT NULL,
	`status` integer NOT NULL,
	`created_at` integer NOT NULL,
	`accepted_at` integer,
	PRIMARY KEY(`follower_id`, `followee_id`),
	FOREIGN KEY (`follower_id`) REFERENCES `persona`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`followee_id`) REFERENCES `persona`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_follow`("follower_id", "followee_id", "status", "created_at", "accepted_at") SELECT "follower_id", "followee_id", "status", "created_at", "accepted_at" FROM `follow`;--> statement-breakpoint
DROP TABLE `follow`;--> statement-breakpoint
ALTER TABLE `__new_follow` RENAME TO `follow`;--> statement-breakpoint
CREATE INDEX `follow_followee_idx` ON `follow` (`followee_id`);--> statement-breakpoint
ALTER TABLE `audience` ADD `persona_id` text REFERENCES `persona`(`id`) ON DELETE cascade;--> statement-breakpoint
UPDATE `audience` SET `persona_id` = `owner_id`;--> statement-breakpoint
CREATE INDEX `audience_persona_idx` ON `audience` (`persona_id`);--> statement-breakpoint
-- An audience made without a persona (by the API deployed before this
-- migration, or for the user's own records) is the first persona's.
CREATE TRIGGER `audience_default_persona` AFTER INSERT ON `audience`
WHEN NEW.`persona_id` IS NULL
BEGIN
	UPDATE `audience` SET `persona_id` = NEW.`owner_id` WHERE `id` = NEW.`id`;
END;
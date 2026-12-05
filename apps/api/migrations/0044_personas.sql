-- Personas (顔, docs/accounts-design.md stage A1): what other users see of
-- a person. Each user gets one with their own ID, carrying the display name
-- and the profile; nothing anyone sees changes. `profile` stays until the
-- API that reads it is gone (the API is deployed after this migration).
CREATE TABLE `persona` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`handle` text,
	`name` text NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`icon_key` text,
	`icon_type` text,
	`icon_version` integer DEFAULT 0 NOT NULL,
	`visibility` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `persona_handle_unique` ON `persona` (`handle`);
--> statement-breakpoint
CREATE INDEX `persona_user_idx` ON `persona` (`user_id`);
--> statement-breakpoint
INSERT INTO `persona` (`id`, `user_id`, `name`, `bio`, `icon_key`, `icon_type`,
	`icon_version`, `created_at`, `updated_at`)
	SELECT u.`id`, u.`id`, u.`name`, COALESCE(p.`bio`, ''), p.`icon_key`,
		p.`icon_type`, COALESCE(p.`icon_version`, 0), u.`created_at`,
		COALESCE(p.`updated_at`, u.`updated_at`)
	FROM `user` u LEFT JOIN `profile` p ON p.`user_id` = u.`id`;
--> statement-breakpoint
-- Every new user gets their first persona, with their own ID.
CREATE TRIGGER `user_first_persona` AFTER INSERT ON `user`
BEGIN
	INSERT INTO `persona` (`id`, `user_id`, `name`, `created_at`, `updated_at`)
	VALUES (NEW.`id`, NEW.`id`, NEW.`name`, NEW.`created_at`, NEW.`updated_at`);
END;
--> statement-breakpoint
-- The API deployed before this migration may still write, until the new one
-- is deployed: its changes reach the first persona too. (The `profile`
-- triggers go with the table.)
CREATE TRIGGER `user_name_first_persona` AFTER UPDATE OF `name` ON `user`
BEGIN
	UPDATE `persona` SET `name` = NEW.`name` WHERE `id` = NEW.`id`;
END;
--> statement-breakpoint
CREATE TRIGGER `profile_insert_first_persona` AFTER INSERT ON `profile`
BEGIN
	UPDATE `persona` SET `bio` = NEW.`bio`, `icon_key` = NEW.`icon_key`,
		`icon_type` = NEW.`icon_type`, `icon_version` = NEW.`icon_version`,
		`updated_at` = NEW.`updated_at`
	WHERE `id` = NEW.`user_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `profile_update_first_persona` AFTER UPDATE ON `profile`
BEGIN
	UPDATE `persona` SET `bio` = NEW.`bio`, `icon_key` = NEW.`icon_key`,
		`icon_type` = NEW.`icon_type`, `icon_version` = NEW.`icon_version`,
		`updated_at` = NEW.`updated_at`
	WHERE `id` = NEW.`user_id`;
END;

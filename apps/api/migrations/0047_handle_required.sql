-- Every persona has an ID (handle): those without one get a random one, a
-- new user's first persona is given one, and none is left without one.
-- `persona` has child tables and is not rebuilt for a NOT NULL: triggers
-- refuse a missing handle instead. 40 random bits make a clash unlikely;
-- should one happen, the unique index stops the statement (and the
-- migration, which then changes nothing).
UPDATE `persona` SET `handle` = 'u' || lower(hex(randomblob(5)))
WHERE `handle` IS NULL;
--> statement-breakpoint
DROP TRIGGER `user_first_persona`;
--> statement-breakpoint
CREATE TRIGGER `user_first_persona` AFTER INSERT ON `user`
BEGIN
	INSERT INTO `persona` (`id`, `user_id`, `handle`, `name`, `created_at`,
		`updated_at`)
	VALUES (NEW.`id`, NEW.`id`, 'u' || lower(hex(randomblob(5))), NEW.`name`,
		NEW.`created_at`, NEW.`updated_at`);
END;
--> statement-breakpoint
CREATE TRIGGER `persona_handle_required_insert` BEFORE INSERT ON `persona`
WHEN NEW.`handle` IS NULL
BEGIN
	SELECT RAISE(ABORT, 'persona handle is required');
END;
--> statement-breakpoint
CREATE TRIGGER `persona_handle_required_update` BEFORE UPDATE OF `handle` ON `persona`
WHEN NEW.`handle` IS NULL
BEGIN
	SELECT RAISE(ABORT, 'persona handle is required');
END;

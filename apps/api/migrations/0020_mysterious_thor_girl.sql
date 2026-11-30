ALTER TABLE `book` ADD `label` text;--> statement-breakpoint
-- Imprints such as 角川文庫 were stored as series. Move them to the label;
-- their "volume" was the imprint's serial number, so it goes too. A series
-- with a manga volume is a work, whatever its name.
UPDATE `book`
SET `label` = (SELECT `name` FROM `book_series` WHERE `id` = `book`.`series_id`),
  `series_id` = NULL,
  `volume_number` = NULL
WHERE `series_id` IN (
  SELECT s.`id` FROM `book_series` s
  WHERE (s.`name` GLOB '*文庫*' OR s.`name` GLOB '*新書*' OR s.`name` GLOB '*選書*')
    AND NOT EXISTS (
      SELECT 1 FROM `book` m, json_each(m.`genres`) g
      WHERE m.`series_id` = s.`id` AND g.`value` = 'manga'
    )
);--> statement-breakpoint
-- The emptied imprint series would still be offered as series names.
DELETE FROM `book_series`
WHERE (`name` GLOB '*文庫*' OR `name` GLOB '*新書*' OR `name` GLOB '*選書*')
  AND NOT EXISTS (SELECT 1 FROM `book` WHERE `series_id` = `book_series`.`id`);

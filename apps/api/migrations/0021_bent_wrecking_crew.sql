ALTER TABLE `book` ADD `temporary_location` text;--> statement-breakpoint
ALTER TABLE `book` ADD `temporary_location_at` integer;--> statement-breakpoint
-- One spelling per publisher, as normalizePublisher writes new books.
UPDATE `book` SET `publisher` = 'KADOKAWA'
WHERE `publisher` IN (
  'ＫＡＤＯＫＡＷＡ', '株式会社KADOKAWA', '株式会社ＫＡＤＯＫＡＷＡ', 'kadokawa',
  '角川書店', '角川グループパブリッシング', '角川グループホールディングス',
  '角川学芸出版', '角川マガジンズ'
);--> statement-breakpoint
-- A new copy with no price costs what its book's price code says (the code's
-- 8th to 12th digits), as a price code entered later now fills it in.
UPDATE `book_copy` SET `purchase_price` = (
  SELECT CAST(substr(b.`price_code`, 8, 5) AS INTEGER) FROM `book` b
  WHERE b.`id` = `book_copy`.`book_id`
)
WHERE `acquisition_condition` = 'new' AND `purchase_price` IS NULL
  AND `book_id` IN (
    SELECT `id` FROM `book`
    -- 13 digits starting 191 or 192 (D1 rejects long GLOB patterns).
    WHERE length(`price_code`) = 13
      AND substr(`price_code`, 1, 3) IN ('191', '192')
      AND `price_code` NOT GLOB '*[^0-9]*'
  );
--> statement-breakpoint
-- Authors lost to PATCH requests that left `authors` out (it defaulted to an
-- empty list), restored from openBD. One statement per author (D1 limits
-- compound SELECTs). A book is skipped once it has any other author.
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '知念実希人', '著者' FROM `book` b
WHERE b.`isbn13` = '9784334792145'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('知念実希人'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '知念実希人', '著者' FROM `book` b
WHERE b.`isbn13` = '9784334774653'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('知念実希人'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '住野よる', '著者' FROM `book` b
WHERE b.`isbn13` = '9784575522099'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('住野よる'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '住野よる', '著者' FROM `book` b
WHERE b.`isbn13` = '9784575519945'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('住野よる'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '櫛木理宇', '著者' FROM `book` b
WHERE b.`isbn13` = '9784344430259'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('櫛木理宇'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '塩田武士', '著者' FROM `book` b
WHERE b.`isbn13` = '9784065148259'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('塩田武士'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '志駕晃', '著者' FROM `book` b
WHERE b.`isbn13` = '9784800290144'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('志駕晃'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 0, '宮本深礼', '著者' FROM `book` b
WHERE b.`isbn13` = '9784086313223'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 0 OR x.`name` NOT IN ('宮本深礼', '堀井雄二', '山崎貴'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 1, '堀井雄二', '原作' FROM `book` b
WHERE b.`isbn13` = '9784086313223'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 1 OR x.`name` NOT IN ('宮本深礼', '堀井雄二', '山崎貴'))
  );--> statement-breakpoint
INSERT INTO `book_author` (`book_id`, `position`, `name`, `role`)
SELECT b.`id`, 2, '山崎貴', '脚本' FROM `book` b
WHERE b.`isbn13` = '9784086313223'
  AND NOT EXISTS (
    SELECT 1 FROM `book_author` x
    WHERE x.`book_id` = b.`id`
      AND (x.`position` = 2 OR x.`name` NOT IN ('宮本深礼', '堀井雄二', '山崎貴'))
  );

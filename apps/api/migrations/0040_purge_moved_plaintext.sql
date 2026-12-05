-- Plaintext rows of users whose records already moved to encrypted storage
-- (docs/e2ee-design.md): deleted, as new moves now do (plaintext-purge.ts).
DELETE FROM `book_tag_assignment` WHERE `book_id` IN (SELECT `id` FROM `book` WHERE `user_id` IN (SELECT `user_id` FROM `library_sealed`));
--> statement-breakpoint
DELETE FROM `book_author` WHERE `book_id` IN (SELECT `id` FROM `book` WHERE `user_id` IN (SELECT `user_id` FROM `library_sealed`));
--> statement-breakpoint
DELETE FROM `book_copy` WHERE `book_id` IN (SELECT `id` FROM `book` WHERE `user_id` IN (SELECT `user_id` FROM `library_sealed`));
--> statement-breakpoint
DELETE FROM `book` WHERE `user_id` IN (SELECT `user_id` FROM `library_sealed`);
--> statement-breakpoint
DELETE FROM `book_series` WHERE `user_id` IN (SELECT `user_id` FROM `library_sealed`);
--> statement-breakpoint
DELETE FROM `book_tag` WHERE `user_id` IN (SELECT `user_id` FROM `library_sealed`);
--> statement-breakpoint
DELETE FROM `library_location` WHERE `user_id` IN (SELECT `user_id` FROM `library_sealed`);
--> statement-breakpoint
DELETE FROM `sleep_record` WHERE `user_id` IN (SELECT `user_id` FROM `sleep_sealed`);

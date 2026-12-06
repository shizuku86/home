CREATE TABLE `sealed_space` (
	`user_id` text NOT NULL,
	`space` text NOT NULL,
	`audience_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `space`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- Where each kind of records went when it moved out of plaintext.
INSERT OR IGNORE INTO `sealed_space` (`user_id`, `space`, `audience_id`, `created_at`)
SELECT `user_id`, 'library', `audience_id`, `sealed_at` FROM `library_sealed`;
--> statement-breakpoint
INSERT OR IGNORE INTO `sealed_space` (`user_id`, `space`, `audience_id`, `created_at`)
SELECT `user_id`, 'items', `audience_id`, `sealed_at` FROM `items_sealed`;
--> statement-breakpoint
INSERT OR IGNORE INTO `sealed_space` (`user_id`, `space`, `audience_id`, `created_at`)
SELECT `user_id`, 'food', `audience_id`, `sealed_at` FROM `food_sealed`;
--> statement-breakpoint
INSERT OR IGNORE INTO `sealed_space` (`user_id`, `space`, `audience_id`, `created_at`)
SELECT `user_id`, 'sleep', `audience_id`, `sealed_at` FROM `sleep_sealed`;

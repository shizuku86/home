CREATE TABLE `library_sealed` (
	`user_id` text PRIMARY KEY NOT NULL,
	`audience_id` text NOT NULL,
	`sealed_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);

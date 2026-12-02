CREATE TABLE `login_derived` (
	`user_id` text PRIMARY KEY NOT NULL,
	`derived_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);

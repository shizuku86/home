CREATE TABLE `device_control` (
	`user_id` text PRIMARY KEY NOT NULL,
	`controlled` integer NOT NULL,
	`changed_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);

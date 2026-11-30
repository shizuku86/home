CREATE TABLE `tracked_item` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`category` text,
	`notes` text,
	`started_at` integer,
	`lifetime_days` integer,
	`expires_at` integer,
	`reminder_lead_days` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`reminder_at` integer,
	`notified_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tracked_item_user_due_idx` ON `tracked_item` (`user_id`,`status`,`notified_at`,`reminder_at`);
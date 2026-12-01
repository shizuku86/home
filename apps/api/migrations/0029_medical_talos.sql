CREATE TABLE `invite` (
	`id` text PRIMARY KEY NOT NULL,
	`inviter_id` text NOT NULL,
	`kind` integer NOT NULL,
	`code_hmac` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`failed_attempts` integer DEFAULT 0 NOT NULL,
	`used_at` integer,
	`used_by` text,
	`proof_key_version` integer,
	`proof` text,
	FOREIGN KEY (`inviter_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`used_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `invite_inviter_idx` ON `invite` (`inviter_id`);
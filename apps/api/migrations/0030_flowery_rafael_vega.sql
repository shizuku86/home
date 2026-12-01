CREATE TABLE `audience` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`version` integer NOT NULL,
	`write_epoch` integer NOT NULL,
	`readable_epochs` text NOT NULL,
	`statement` text NOT NULL,
	`signature` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `audience_owner_idx` ON `audience` (`owner_id`);--> statement-breakpoint
CREATE TABLE `audience_member` (
	`audience_id` text NOT NULL,
	`epoch` integer NOT NULL,
	`member_id` text NOT NULL,
	`wrapped_key` text NOT NULL,
	`signature` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`audience_id`, `epoch`, `member_id`),
	FOREIGN KEY (`audience_id`) REFERENCES `audience`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `audience_member_member_idx` ON `audience_member` (`member_id`);--> statement-breakpoint
CREATE TABLE `owner_index` (
	`audience_id` text NOT NULL,
	`epoch` integer NOT NULL,
	`version` integer NOT NULL,
	`nonce` text NOT NULL,
	`body` text NOT NULL,
	`signature` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`audience_id`, `epoch`),
	FOREIGN KEY (`audience_id`) REFERENCES `audience`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sealed_item` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`kind` integer NOT NULL,
	`audience_id` text NOT NULL,
	`epoch` integer NOT NULL,
	`version` integer NOT NULL,
	`state` integer NOT NULL,
	`content_id` text NOT NULL,
	`wrap_nonce` text NOT NULL,
	`wrapped_data_key` text NOT NULL,
	`content_nonce` text NOT NULL,
	`ciphertext` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`audience_id`) REFERENCES `audience`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sealed_item_audience_idx` ON `sealed_item` (`audience_id`);--> statement-breakpoint
CREATE TABLE `write_guard` (
	`must_change` integer NOT NULL
);

CREATE TABLE `key_bundle` (
	`user_id` text NOT NULL,
	`key_version` integer NOT NULL,
	`kind` integer NOT NULL,
	`kdf` integer NOT NULL,
	`opslimit` integer NOT NULL,
	`memlimit` integer NOT NULL,
	`salt` text NOT NULL,
	`nonce` text NOT NULL,
	`ciphertext` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `key_version`, `kind`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_key` (
	`user_id` text NOT NULL,
	`key_version` integer NOT NULL,
	`signing_public` text NOT NULL,
	`receiving_public` text NOT NULL,
	`certificate_created_at` integer NOT NULL,
	`signature` text NOT NULL,
	`created_at` integer NOT NULL,
	`replaced_at` integer,
	PRIMARY KEY(`user_id`, `key_version`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `vault` (
	`user_id` text PRIMARY KEY NOT NULL,
	`key_version` integer NOT NULL,
	`version` integer NOT NULL,
	`nonce` text NOT NULL,
	`ciphertext` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);

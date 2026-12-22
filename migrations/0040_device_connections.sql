CREATE TABLE `device_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`device_code_hash` text NOT NULL,
	`user_code` text NOT NULL,
	`client_name` text NOT NULL,
	`status` text NOT NULL,
	`account_id` text,
	`project_id` text,
	`api_key_id` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`last_polled_at` integer,
	`decided_at` integer,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `device_connections_device_code_hash_unique` ON `device_connections` (`device_code_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `device_connections_user_code_unique` ON `device_connections` (`user_code`);--> statement-breakpoint
CREATE INDEX `device_connections_expires_idx` ON `device_connections` (`expires_at`);
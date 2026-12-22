CREATE TABLE `feedback_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`api_key_id` text NOT NULL,
	`kind` text NOT NULL,
	`summary` text NOT NULL,
	`error_code` text,
	`tool` text,
	`agent` text,
	`person_confirmed` integer NOT NULL,
	`created_at` integer NOT NULL,
	`delivered_at` integer,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `feedback_reports_account_created_idx` ON `feedback_reports` (`account_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `feedback_reports_created_idx` ON `feedback_reports` (`created_at`);
CREATE TABLE `notify_questions` (
	`id` text PRIMARY KEY NOT NULL,
	`hook_id` text NOT NULL,
	`account_id` text NOT NULL,
	`type` text NOT NULL,
	`question` text NOT NULL,
	`detail` text,
	`options` text,
	`risk` text NOT NULL,
	`idempotency_key` text,
	`answer` text,
	`answered_at` integer,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`hook_id`) REFERENCES `notify_hooks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notify_questions_idempotency_unique` ON `notify_questions` (`hook_id`,`idempotency_key`);--> statement-breakpoint
CREATE INDEX `notify_questions_hook_idx` ON `notify_questions` (`hook_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `notify_questions_created_idx` ON `notify_questions` (`created_at`);--> statement-breakpoint
ALTER TABLE `notify_deliveries` ADD `question_id` text;
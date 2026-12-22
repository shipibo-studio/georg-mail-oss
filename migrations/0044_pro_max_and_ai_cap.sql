ALTER TABLE `account_ai_settings` ADD `workers_ai_month` text;--> statement-breakpoint
ALTER TABLE `account_ai_settings` ADD `workers_ai_runs` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- The paid plan is sold as Pro Max (decided 2026-11-06); its id stays 'paid'.
UPDATE `plans` SET `name` = 'Pro Max' WHERE `id` = 'paid';

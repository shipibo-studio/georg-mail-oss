ALTER TABLE `api_keys` ADD `sensitive_access` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `sensitivity` text;--> statement-breakpoint
-- Keys that never expire were created with direct database access, for people (pnpm keys:create):
-- they keep reading everything, as before.
UPDATE `api_keys` SET `sensitive_access` = true WHERE `expires_at` IS NULL;

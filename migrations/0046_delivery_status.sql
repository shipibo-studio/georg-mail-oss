ALTER TABLE `outbound_messages` ADD `provider_message_id` text;--> statement-breakpoint
ALTER TABLE `outbound_messages` ADD `delivery_status` text DEFAULT 'sent' NOT NULL;--> statement-breakpoint
ALTER TABLE `outbound_messages` ADD `delivery_detail` text;--> statement-breakpoint
ALTER TABLE `outbound_messages` ADD `delivery_updated_at` integer;--> statement-breakpoint
CREATE INDEX `outbound_messages_provider_id_idx` ON `outbound_messages` (`provider_message_id`);
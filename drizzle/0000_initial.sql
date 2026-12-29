CREATE TABLE `deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`message_id` integer NOT NULL,
	`rule_id` integer,
	`rule_key` text NOT NULL,
	`rule_name` text,
	`destination_id` integer,
	`destination_name` text NOT NULL,
	`destination_webhook_id` text NOT NULL,
	`destination_thread_id` text NOT NULL,
	`retry_destination_name` text,
	`retry_webhook_id` text,
	`retry_thread_id` text,
	`payload` text NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer,
	`lease_until` integer,
	`failure_code` text,
	`discord_message_id` text,
	`created_at` integer NOT NULL,
	`sent_at` integer,
	`failed_at` integer,
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`rule_id`) REFERENCES `rules`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`destination_id`) REFERENCES `destinations`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "deliveries_status" CHECK("deliveries"."status" IN ('pending', 'sending', 'sent', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `deliveries_message_rule_destination` ON `deliveries` (`message_id`,`rule_key`,`destination_id`);--> statement-breakpoint
CREATE INDEX `deliveries_status_next_attempt` ON `deliveries` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE TABLE `destinations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`webhook_id` text NOT NULL,
	`thread_id` text DEFAULT '' NOT NULL,
	`token_encrypted` text NOT NULL,
	`webhook_name` text NOT NULL,
	`status` text DEFAULT 'ok' NOT NULL,
	`last_sent_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT "destinations_status" CHECK("destinations"."status" IN ('ok', 'refused'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `destinations_name_unique` ON `destinations` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `destinations_webhook_thread` ON `destinations` (`webhook_id`,`thread_id`);--> statement-breakpoint
CREATE TABLE `environments` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`project` text,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_key` text NOT NULL,
	`attempted_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_attempts_client_time` ON `login_attempts` (`client_key`,`attempted_at`);--> statement-breakpoint
CREATE INDEX `login_attempts_time` ON `login_attempts` (`attempted_at`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`origin` text NOT NULL,
	`raw_body` text,
	`received_at` integer NOT NULL,
	`processed_at` integer,
	`kind` text DEFAULT 'unknown' NOT NULL,
	`outcome` text,
	`project` text,
	`application` text,
	`environment_id` text,
	`environment_name` text,
	`server` text,
	`service_id` text,
	`service_type` text,
	`database_type` text,
	`database_name` text,
	`volume` text,
	`backup_size_bytes` integer,
	`error_text` text,
	`build_link` text,
	`detail_message` text,
	`series_key` text,
	`late_backup_of_id` integer,
	`situations` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`late_backup_of_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "messages_origin" CHECK("messages"."origin" IN ('dokploy', 'relay'))
);
--> statement-breakpoint
CREATE INDEX `messages_unprocessed` ON `messages` (`id`) WHERE "messages"."processed_at" IS NULL;--> statement-breakpoint
CREATE INDEX `messages_series` ON `messages` (`series_key`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `messages_late_backup_observation` ON `messages` (`late_backup_of_id`);--> statement-breakpoint
CREATE INDEX `messages_received` ON `messages` (`received_at`);--> statement-breakpoint
CREATE TABLE `people` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`discord_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "people_kind" CHECK("people"."kind" IN ('user', 'role'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `people_name_unique` ON `people` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `people_kind_discord_id` ON `people` (`kind`,`discord_id`);--> statement-breakpoint
CREATE TABLE `refused_webhook_credentials` (
	`webhook_id` text NOT NULL,
	`credential_digest` text NOT NULL,
	PRIMARY KEY(`webhook_id`, `credential_digest`)
);
--> statement-breakpoint
CREATE TABLE `relay_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`intake_secret_hash` text NOT NULL,
	`intake_secret_encrypted` text NOT NULL,
	`password_hash` text NOT NULL,
	`default_destination_id` integer,
	`last_tick_at` integer,
	`watch_since` integer NOT NULL,
	`last_test_at` integer,
	FOREIGN KEY (`default_destination_id`) REFERENCES `destinations`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "relay_state_single_row" CHECK("relay_state"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `rule_destinations` (
	`rule_id` integer NOT NULL,
	`destination_id` integer NOT NULL,
	PRIMARY KEY(`rule_id`, `destination_id`),
	FOREIGN KEY (`rule_id`) REFERENCES `rules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`destination_id`) REFERENCES `destinations`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `rule_people` (
	`rule_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	PRIMARY KEY(`rule_id`, `person_id`),
	FOREIGN KEY (`rule_id`) REFERENCES `rules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`active` integer NOT NULL,
	`events` text NOT NULL,
	`conditions` text NOT NULL,
	`mention_here` integer NOT NULL,
	`mention_everyone` integer NOT NULL,
	`content_template` text NOT NULL,
	`title_template` text NOT NULL,
	`keep_details` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `webhook_controls` (
	`webhook_id` text PRIMARY KEY NOT NULL,
	`lease_until` integer,
	`blocked_until` integer
);

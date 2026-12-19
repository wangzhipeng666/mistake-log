CREATE TABLE `preferences` (
	`owner` text PRIMARY KEY NOT NULL,
	`hide_samples` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`created` integer NOT NULL,
	`revision` integer NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `owner_created` ON `questions` (`owner`,`created`);
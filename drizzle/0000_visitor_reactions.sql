CREATE TABLE `reactions` (
	`work_id` text NOT NULL,
	`visitor_id` text NOT NULL,
	`reaction` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`work_id`, `visitor_id`),
	CONSTRAINT "reactions_reaction_check" CHECK("reactions"."reaction" IN ('love', 'hype', 'tears', 'brain', 'crown'))
);
--> statement-breakpoint
CREATE INDEX `reactions_work_reaction_idx` ON `reactions` (`work_id`,`reaction`);

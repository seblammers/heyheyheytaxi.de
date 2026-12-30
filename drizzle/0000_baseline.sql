CREATE TYPE "public"."post_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link_url" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"ready_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	CONSTRAINT "announcements_title_check" CHECK (char_length("announcements"."title") between 1 and 200),
	CONSTRAINT "announcements_body_check" CHECK (char_length("announcements"."body") between 1 and 200),
	CONSTRAINT "announcements_fit_bluesky" CHECK (char_length("announcements"."title") + char_length("announcements"."body") <= 236),
	CONSTRAINT "announcements_status_check" CHECK ("announcements"."status" in ('draft', 'ready')),
	CONSTRAINT "announcements_ready_at" CHECK (("announcements"."status" = 'ready') = ("announcements"."ready_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"author_name" text,
	"author_email" text,
	"status" "post_status" DEFAULT 'pending' NOT NULL,
	"like_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_token_hash" text,
	"updated_at" timestamp with time zone,
	CONSTRAINT "posts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "social_deliveries" (
	"site" text NOT NULL,
	"post_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"slug" text NOT NULL,
	"external_id" text,
	"external_url" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" text DEFAULT 'story' NOT NULL,
	CONSTRAINT "social_deliveries_pkey" PRIMARY KEY("site","post_id","platform"),
	CONSTRAINT "social_deliveries_platform_check" CHECK ("social_deliveries"."platform" in ('mastodon', 'bluesky', 'instagram')),
	CONSTRAINT "social_deliveries_source_check" CHECK ("social_deliveries"."source" in ('story', 'announcement')),
	CONSTRAINT "social_deliveries_status_check" CHECK ("social_deliveries"."status" in ('pending', 'sending', 'sent', 'failed', 'skipped'))
);
--> statement-breakpoint
CREATE INDEX "social_deliveries_due" ON "social_deliveries" USING btree ("site","status","next_attempt_at");
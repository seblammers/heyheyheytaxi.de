import { sql } from 'drizzle-orm';
import {
	pgTable,
	uuid,
	text,
	timestamp,
	integer,
	pgEnum,
	primaryKey,
	index,
	check,
	type PgColumn
} from 'drizzle-orm/pg-core';

// Matches the Supabase DB as inspected on 2026-12-30 (plans/supabase-to-postgres_v1.md §1.3),
// with one change: all timestamps are timestamptz (plan D5). Migrations live in drizzle/.

export const postStatusEnum = pgEnum('post_status', ['pending', 'approved', 'rejected']);

export const posts = pgTable('posts', {
	id: uuid('id').defaultRandom().primaryKey(),
	slug: text('slug').unique().notNull(),
	title: text('title').notNull(),
	content: text('content').notNull(), // Sanitized HTML from SimpleEditor (TipTap)
	authorName: text('author_name'),
	authorEmail: text('author_email'),
	status: postStatusEnum('status').default('pending').notNull(),
	likeCount: integer('like_count').default(0).notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	/** Bcrypt hash of the edit token (Geheimcode) */
	editTokenHash: text('edit_token_hash'),
	/** Set when the author edits the story */
	updatedAt: timestamp('updated_at', { withTimezone: true })
});

// Type exports for use in components
export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;

// Shape that is safe to send to the browser – never includes email or token hash
export type PublicPost = Omit<Post, 'authorEmail' | 'editTokenHash'>;

/**
 * Allowlist for every query whose result can reach the browser. The mapped type makes
 * TypeScript reject a missing or extra column, so authorEmail and editTokenHash can't
 * slip in, and a new column stays private until it is added here on purpose.
 */
export const publicPostColumns = {
	id: posts.id,
	slug: posts.slug,
	title: posts.title,
	content: posts.content,
	authorName: posts.authorName,
	status: posts.status,
	likeCount: posts.likeCount,
	createdAt: posts.createdAt,
	updatedAt: posts.updatedAt
} satisfies { [K in keyof PublicPost]: PgColumn };

// Social auto-posting state, one row per story and platform.
// No FK to posts on purpose: rows outlive deleted stories.
export const socialDeliveries = pgTable(
	'social_deliveries',
	{
		/** Host of PUBLIC_SITE_URL, e.g. heyheyheytaxi.de */
		site: text('site').notNull(),
		/** posts.id or announcements.id, see source */
		postId: uuid('post_id').notNull(),
		platform: text('platform', { enum: ['mastodon', 'bluesky', 'instagram'] }).notNull(),
		status: text('status', { enum: ['pending', 'sending', 'sent', 'failed', 'skipped'] })
			.default('pending')
			.notNull(),
		/** Snapshot for humans: story slug or announcement label */
		slug: text('slug').notNull(),
		/** Mastodon status id / at:// uri / IG media id */
		externalId: text('external_id'),
		externalUrl: text('external_url'),
		attempts: integer('attempts').default(0).notNull(),
		lastError: text('last_error'),
		nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
		claimedAt: timestamp('claimed_at', { withTimezone: true }),
		sentAt: timestamp('sent_at', { withTimezone: true }),
		/** = first seen as approved, drives the posting delay */
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		source: text('source', { enum: ['story', 'announcement'] })
			.default('story')
			.notNull()
	},
	(table) => [
		primaryKey({
			name: 'social_deliveries_pkey',
			columns: [table.site, table.postId, table.platform]
		}),
		index('social_deliveries_due').on(table.site, table.status, table.nextAttemptAt),
		check(
			'social_deliveries_platform_check',
			sql`${table.platform} in ('mastodon', 'bluesky', 'instagram')`
		),
		check('social_deliveries_source_check', sql`${table.source} in ('story', 'announcement')`),
		check(
			'social_deliveries_status_check',
			sql`${table.status} in ('pending', 'sending', 'sent', 'failed', 'skipped')`
		)
	]
);

export type SocialDelivery = typeof socialDeliveries.$inferSelect;
export type SocialPlatform = SocialDelivery['platform'];
export type SocialStatus = SocialDelivery['status'];
export type SocialSource = SocialDelivery['source'];

// Announcements posted via the admin. Length limits are enforced here and in the admin form.
export const announcements = pgTable(
	'announcements',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		title: text('title').notNull(),
		body: text('body').notNull(),
		/** Optional, default: homepage */
		linkUrl: text('link_url'),
		status: text('status', { enum: ['draft', 'ready'] })
			.default('draft')
			.notNull(),
		/** Set on release; only the last 24 h get posted */
		readyAt: timestamp('ready_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
	},
	(table) => [
		check('announcements_title_check', sql`char_length(${table.title}) between 1 and 200`),
		check('announcements_body_check', sql`char_length(${table.body}) between 1 and 200`),
		// Hard limit so nothing is ever shortened: Bluesky allows 300 graphemes, minus
		// hashtags (60) and separators (4). char_length counts code points, which is
		// never less than graphemes, so this is a safe upper bound.
		check(
			'announcements_fit_bluesky',
			sql`char_length(${table.title}) + char_length(${table.body}) <= 236`
		),
		check('announcements_status_check', sql`${table.status} in ('draft', 'ready')`),
		check(
			'announcements_ready_at',
			sql`(${table.status} = 'ready') = (${table.readyAt} is not null)`
		)
	]
);

export type Announcement = typeof announcements.$inferSelect;

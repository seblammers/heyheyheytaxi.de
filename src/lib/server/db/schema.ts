import {
	pgTable,
	uuid,
	text,
	timestamp,
	integer,
	pgEnum,
	primaryKey,
	index
} from 'drizzle-orm/pg-core';

export const postStatusEnum = pgEnum('post_status', ['pending', 'approved', 'rejected']);

export const posts = pgTable('posts', {
	id: uuid('id').defaultRandom().primaryKey(),
	slug: text('slug').unique().notNull(),
	title: text('title').notNull(),
	content: text('content').notNull(), // HTML from Edra/Tiptap
	authorName: text('author_name'),
	authorEmail: text('author_email'),
	status: postStatusEnum('status').default('pending').notNull(),
	likeCount: integer('like_count').default(0).notNull(),
	createdAt: timestamp('created_at').defaultNow().notNull(),
	editTokenHash: text('edit_token_hash'),
	updatedAt: timestamp('updated_at')
});

// Type exports for use in components
export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;

// Shape that is safe to send to the browser – never includes email or token hash
export type PublicPost = Omit<Post, 'authorEmail' | 'editTokenHash'>;

// Social auto-posting state, one row per story and platform.
// Created by drizzle/migrations/add_social_deliveries.sql (RLS on, no policies:
// only the service-role client in #lib/server/social may access it).
// No FK to posts on purpose: rows outlive deleted stories.
export const socialDeliveries = pgTable(
	'social_deliveries',
	{
		site: text('site').notNull(),
		postId: uuid('post_id').notNull(),
		platform: text('platform', { enum: ['mastodon', 'bluesky', 'instagram'] }).notNull(),
		// Added by drizzle/migrations/add_announcements.sql; postId is the id in that table
		source: text('source', { enum: ['story', 'announcement'] })
			.default('story')
			.notNull(),
		status: text('status', { enum: ['pending', 'sending', 'sent', 'failed', 'skipped'] })
			.default('pending')
			.notNull(),
		slug: text('slug').notNull(),
		externalId: text('external_id'),
		externalUrl: text('external_url'),
		attempts: integer('attempts').default(0).notNull(),
		lastError: text('last_error'),
		nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
		claimedAt: timestamp('claimed_at', { withTimezone: true }),
		sentAt: timestamp('sent_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		primaryKey({ columns: [table.site, table.postId, table.platform] }),
		index('social_deliveries_due').on(table.site, table.status, table.nextAttemptAt)
	]
);

export type SocialDelivery = typeof socialDeliveries.$inferSelect;
export type SocialPlatform = SocialDelivery['platform'];
export type SocialStatus = SocialDelivery['status'];
export type SocialSource = SocialDelivery['source'];

// Announcements posted via the admin (drizzle/migrations/add_announcements.sql,
// RLS on, no policies). Length limits are enforced there and in the admin form.
export const announcements = pgTable('announcements', {
	id: uuid('id').defaultRandom().primaryKey(),
	title: text('title').notNull(),
	body: text('body').notNull(),
	linkUrl: text('link_url'),
	status: text('status', { enum: ['draft', 'ready'] })
		.default('draft')
		.notNull(),
	readyAt: timestamp('ready_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true })
});

export type Announcement = typeof announcements.$inferSelect;

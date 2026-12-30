import { and, asc, eq, gte } from 'drizzle-orm';
import { storyImageCta } from '#lib/seo.ts';
import { absoluteUrl, postUrl } from '#lib/server/feed-utils.ts';
import { storyPreview } from '#lib/server/story-preview.ts';
import { db } from '#lib/server/db/index.ts';
import { announcements, posts } from '#lib/server/db/schema.ts';
import { storyByline } from '#lib/utils/social-text.ts';
import type { SocialItem, SocialSource } from './types.ts';

/** Announcements are time-sensitive: only those released within this window get queued */
export const ANNOUNCEMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

// --- Stories ---

// Never select author_email or edit_token_hash: nothing here needs them
const storyColumns = {
	id: posts.id,
	slug: posts.slug,
	title: posts.title,
	content: posts.content,
	authorName: posts.authorName,
	status: posts.status
};

/** Also used by the admin preview, so it shows exactly what would be posted */
export function socialStoryFrom(post: {
	id: string;
	slug: string;
	title: string;
	authorName: string | null;
	content: string;
}): SocialItem {
	return {
		kind: 'story',
		id: post.id,
		slug: post.slug,
		title: post.title,
		byline: storyByline(post.authorName),
		preview: storyPreview(post.content),
		url: postUrl(post.slug),
		// Portrait JPEG made for the Instagram API (src/routes/ig/lesen/[slug].jpg)
		instagramImageUrl: absoluteUrl(`/ig/lesen/${encodeURIComponent(post.slug)}.jpg`),
		imageCta: storyImageCta
	};
}

// --- Announcements ---

/** Also used by the admin preview */
export function socialAnnouncementFrom(announcement: {
	id: string;
	title: string;
	body: string;
	linkUrl: string | null;
}): SocialItem {
	return {
		kind: 'announcement',
		id: announcement.id,
		// Readable label for the deliveries table and alert emails
		slug: `ankuendigung: ${announcement.title.slice(0, 60)}`,
		title: announcement.title,
		byline: null,
		preview: announcement.body,
		url: announcement.linkUrl || absoluteUrl('/'),
		instagramImageUrl: absoluteUrl(`/ig/ankuendigung/${announcement.id}.jpg`)
	};
}

// --- Loading ---

/**
 * Everything that may be posted: approved stories (oldest first, so posts go out
 * in publication order) and announcements released within the last 24 hours.
 */
export async function getPostableItems(now = new Date()): Promise<SocialItem[]> {
	const releasedAfter = new Date(now.getTime() - ANNOUNCEMENT_WINDOW_MS);
	const [stories, released] = await Promise.all([
		db()
			.select(storyColumns)
			.from(posts)
			.where(eq(posts.status, 'approved'))
			.orderBy(asc(posts.createdAt)),
		db()
			.select()
			.from(announcements)
			.where(and(eq(announcements.status, 'ready'), gte(announcements.readyAt, releasedAfter)))
			.orderBy(asc(announcements.readyAt))
	]);
	return [...stories.map(socialStoryFrom), ...released.map(socialAnnouncementFrom)];
}

export type PostingState =
	{ state: 'deleted' } | { state: 'unapproved' } | { state: 'approved'; item: SocialItem };

/**
 * Current state of one item, read right before posting: a story may have been
 * deleted or sent back to moderation (edits reset the status), an announcement
 * deleted or withdrawn, since it was queued.
 */
export async function getItemForPosting(source: SocialSource, id: string): Promise<PostingState> {
	if (source === 'announcement') {
		const [row] = await db().select().from(announcements).where(eq(announcements.id, id)).limit(1);
		if (!row) return { state: 'deleted' };
		if (row.status !== 'ready') return { state: 'unapproved' };
		return { state: 'approved', item: socialAnnouncementFrom(row) };
	}

	const [row] = await db().select(storyColumns).from(posts).where(eq(posts.id, id)).limit(1);
	if (!row) return { state: 'deleted' };
	if (row.status !== 'approved') return { state: 'unapproved' };
	return { state: 'approved', item: socialStoryFrom(row) };
}

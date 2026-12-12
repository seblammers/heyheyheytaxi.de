import { storyImageCta } from '#lib/seo.ts';
import { absoluteUrl, postUrl } from '#lib/server/feed-utils.ts';
import { storyPreview } from '#lib/server/story-preview.ts';
import { serviceClient } from '#lib/server/db/service.ts';
import { storyByline } from '#lib/utils/social-text.ts';
import type { SocialItem, SocialSource } from './types.ts';

/** Announcements are time-sensitive: only those released within this window get queued */
export const ANNOUNCEMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

// --- Stories ---

type StoryRow = {
	id: string;
	slug: string;
	title: string;
	content: string;
	author_name: string | null;
	status: 'pending' | 'approved' | 'rejected';
};

// Never select author_email or edit_token_hash: nothing here needs them
const STORY_COLUMNS = 'id, slug, title, content, author_name, status';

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

function storyFromRow(row: StoryRow): SocialItem {
	return socialStoryFrom({ ...row, authorName: row.author_name });
}

// --- Announcements ---

type AnnouncementRow = {
	id: string;
	title: string;
	body: string;
	link_url: string | null;
	status: 'draft' | 'ready';
	ready_at: string | null;
};

const ANNOUNCEMENT_COLUMNS = 'id, title, body, link_url, status, ready_at';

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

function announcementFromRow(row: AnnouncementRow): SocialItem {
	return socialAnnouncementFrom({ ...row, linkUrl: row.link_url });
}

// --- Loading ---

/**
 * Everything that may be posted: approved stories (oldest first, so posts go out
 * in publication order) and announcements released within the last 24 hours.
 */
export async function getPostableItems(now = new Date()): Promise<SocialItem[]> {
	const releasedAfter = new Date(now.getTime() - ANNOUNCEMENT_WINDOW_MS).toISOString();
	const [stories, announcements] = await Promise.all([
		serviceClient()
			.from('posts')
			.select(STORY_COLUMNS)
			.eq('status', 'approved')
			.order('created_at', { ascending: true }),
		serviceClient()
			.from('announcements')
			.select(ANNOUNCEMENT_COLUMNS)
			.eq('status', 'ready')
			.gte('ready_at', releasedAfter)
			.order('ready_at', { ascending: true })
	]);
	if (stories.error) throw new Error(`Loading approved stories failed: ${stories.error.message}`);
	if (announcements.error) {
		throw new Error(`Loading announcements failed: ${announcements.error.message}`);
	}
	return [
		...(stories.data as StoryRow[]).map(storyFromRow),
		...(announcements.data as AnnouncementRow[]).map(announcementFromRow)
	];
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
		const { data, error } = await serviceClient()
			.from('announcements')
			.select(ANNOUNCEMENT_COLUMNS)
			.eq('id', id)
			.maybeSingle();
		if (error) throw new Error(`Loading announcement ${id} failed: ${error.message}`);
		if (!data) return { state: 'deleted' };
		const row = data as AnnouncementRow;
		if (row.status !== 'ready') return { state: 'unapproved' };
		return { state: 'approved', item: announcementFromRow(row) };
	}

	const { data, error } = await serviceClient()
		.from('posts')
		.select(STORY_COLUMNS)
		.eq('id', id)
		.maybeSingle();
	if (error) throw new Error(`Loading story ${id} failed: ${error.message}`);
	if (!data) return { state: 'deleted' };
	const row = data as StoryRow;
	if (row.status !== 'approved') return { state: 'unapproved' };
	return { state: 'approved', item: storyFromRow(row) };
}

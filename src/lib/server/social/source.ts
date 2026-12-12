import { postUrl } from '#lib/server/feed-utils.ts';
import { storyPreview } from '#lib/server/story-preview.ts';
import { serviceClient } from '#lib/server/db/service.ts';
import type { SocialStory } from './types.ts';

type StoryRow = {
	id: string;
	slug: string;
	title: string;
	content: string;
	author_name: string | null;
	status: 'pending' | 'approved' | 'rejected';
};

// Never select author_email or edit_token_hash: nothing here needs them
const COLUMNS = 'id, slug, title, content, author_name, status';

/** Also used by the admin preview, so it shows exactly what would be posted */
export function socialStoryFrom(post: {
	id: string;
	slug: string;
	title: string;
	authorName: string | null;
	content: string;
}): SocialStory {
	return {
		id: post.id,
		slug: post.slug,
		title: post.title,
		authorName: post.authorName,
		preview: storyPreview(post.content),
		url: postUrl(post.slug)
	};
}

function toSocialStory(row: StoryRow): SocialStory {
	return socialStoryFrom({ ...row, authorName: row.author_name });
}

/** All approved stories, oldest first (so posts go out in publication order) */
export async function getApprovedStories(): Promise<SocialStory[]> {
	const { data, error } = await serviceClient()
		.from('posts')
		.select(COLUMNS)
		.eq('status', 'approved')
		.order('created_at', { ascending: true });
	if (error) throw new Error(`Loading approved stories failed: ${error.message}`);
	return (data as StoryRow[]).map(toSocialStory);
}

/**
 * Current state of one story, read right before posting: it may have been
 * deleted or sent back to moderation (edits reset the status) since it was queued.
 */
export async function getStoryForPosting(
	id: string
): Promise<
	{ state: 'deleted' } | { state: 'unapproved' } | { state: 'approved'; story: SocialStory }
> {
	const { data, error } = await serviceClient()
		.from('posts')
		.select(COLUMNS)
		.eq('id', id)
		.maybeSingle();
	if (error) throw new Error(`Loading story ${id} failed: ${error.message}`);
	if (!data) return { state: 'deleted' };
	const row = data as StoryRow;
	if (row.status !== 'approved') return { state: 'unapproved' };
	return { state: 'approved', story: toSocialStory(row) };
}

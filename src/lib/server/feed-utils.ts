import { error } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';
import { site } from '#lib/site.ts';
import { db } from '#lib/server/db/index.ts';
import { posts } from '#lib/server/db/schema.ts';
import { sanitizeStoryHtml } from '#lib/server/utils/sanitize.ts';

/** Shared headers for RSS and sitemap: no browser cache, one hour on the CDN */
export const FEED_CACHE_CONTROL = 'max-age=0, s-maxage=3600';

export function escapeXml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

/** Wraps text in CDATA; a literal "]]>" would end the section early, so it's split up */
export function cdata(text: string): string {
	return `<![CDATA[${text.replaceAll(']]>', ']]]]><![CDATA[>')}]]>`;
}

export function absoluteUrl(path: string): string {
	return `${site.url}${path}`;
}

/** Single place for story URLs, so RSS and sitemap can't drift apart */
export function postUrl(slug: string): string {
	// Not resolve(): during a request it returns a path relative to the current page
	return absoluteUrl(`/lesen/${encodeURIComponent(slug)}`);
}

export type FeedPost = {
	slug: string;
	title: string;
	content: string;
	createdAt: Date;
	updatedAt: Date | null;
};

/**
 * Approved stories, newest first. Only approved posts are public; pending and
 * rejected ones must never show up in a feed. Content is sanitized on read,
 * same as in src/routes/lesen/data.remote.ts.
 */
export async function getPublishedPosts(limit?: number): Promise<FeedPost[]> {
	let rows: FeedPost[];
	try {
		const request = db()
			.select({
				slug: posts.slug,
				title: posts.title,
				content: posts.content,
				createdAt: posts.createdAt,
				updatedAt: posts.updatedAt
			})
			.from(posts)
			.where(eq(posts.status, 'approved'))
			.orderBy(desc(posts.createdAt))
			.$dynamic();
		rows = limit ? await request.limit(limit) : await request;
	} catch (dbError) {
		console.error('[getPublishedPosts] Error:', dbError);
		error(500, 'Die Geschichten konnten nicht geladen werden.');
	}

	return rows.map((post) => ({ ...post, content: sanitizeStoryHtml(post.content) }));
}

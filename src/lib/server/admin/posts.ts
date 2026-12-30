import { asc, count, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { posts, publicPostColumns, type PublicPost } from '#lib/server/db/schema.ts';
import { sanitizeStoryHtml } from '#lib/server/utils/sanitize.ts';

export type PostStatus = PublicPost['status'];

/** What the admin sees: the public post plus the author's email for feedback */
export type AdminPost = PublicPost & { authorEmail: string | null };

// Everything except edit_token_hash, which the admin never needs
const adminColumns = { ...publicPostColumns, authorEmail: posts.authorEmail };

function toAdminPost(row: AdminPost): AdminPost {
	return {
		...row,
		// Same sanitizing as on the public pages, so the preview matches what readers see
		content: sanitizeStoryHtml(row.content)
	};
}

/** Open stories oldest first (fair queue), decided ones newest first */
export async function listPosts(status: PostStatus): Promise<AdminPost[]> {
	const rows = await db()
		.select(adminColumns)
		.from(posts)
		.where(eq(posts.status, status))
		.orderBy(status === 'pending' ? asc(posts.createdAt) : desc(posts.createdAt));
	return rows.map(toAdminPost);
}

/** % and _ are wildcards in LIKE; escape them so a search for "50%" means just that */
function likePattern(text: string): string {
	return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * Stories in any status whose title, slug, author name or email contains the text,
 * e.g. for a GDPR request ("which stories do you have from me?"). Newest first.
 */
export async function searchPosts(text: string): Promise<AdminPost[]> {
	const pattern = likePattern(text);
	const rows = await db()
		.select(adminColumns)
		.from(posts)
		.where(
			or(
				ilike(posts.title, pattern),
				ilike(posts.slug, pattern),
				ilike(posts.authorName, pattern),
				ilike(posts.authorEmail, pattern)
			)
		)
		.orderBy(desc(posts.createdAt))
		.limit(50);
	return rows.map(toAdminPost);
}

export async function countPosts(): Promise<Record<PostStatus, number>> {
	const rows = await db()
		.select({ status: posts.status, count: count() })
		.from(posts)
		.groupBy(posts.status);
	const counts: Record<PostStatus, number> = { pending: 0, approved: 0, rejected: 0 };
	for (const row of rows) counts[row.status] = row.count;
	return counts;
}

/** Only changes the status; returns false if the story no longer exists */
export async function setPostStatus(id: string, status: PostStatus): Promise<boolean> {
	const updated = await db()
		.update(posts)
		.set({ status })
		.where(eq(posts.id, id))
		.returning({ id: posts.id });
	return updated.length === 1;
}

export async function getPost(id: string): Promise<AdminPost | null> {
	const [row] = await db().select(adminColumns).from(posts).where(eq(posts.id, id)).limit(1);
	return row ? toAdminPost(row) : null;
}

export type AdminPostEdit = { title: string; content: string; authorName: string };

/**
 * Corrections by the admin (typos, personal data in the text, author name). Keeps the
 * status and leaves updated_at alone: that marks edits by the author, which send a
 * story back to moderation. Posts already on social media keep the old text.
 */
export async function updatePostByAdmin(id: string, edit: AdminPostEdit): Promise<boolean> {
	const updated = await db()
		.update(posts)
		.set(edit)
		.where(eq(posts.id, id))
		.returning({ id: posts.id });
	return updated.length === 1;
}

/** GDPR erasure of the contact address; the story itself stays */
export async function removeAuthorEmail(id: string): Promise<boolean> {
	const updated = await db()
		.update(posts)
		.set({ authorEmail: null })
		.where(eq(posts.id, id))
		.returning({ id: posts.id });
	return updated.length === 1;
}

/**
 * Deletes the story. Its social delivery rows stay (no FK): sent ones are the record of
 * what is still online, unsent ones are skipped by the next run ("Deleted").
 */
export async function deletePostByAdmin(id: string): Promise<boolean> {
	const deleted = await db().delete(posts).where(eq(posts.id, id)).returning({ id: posts.id });
	return deleted.length === 1;
}

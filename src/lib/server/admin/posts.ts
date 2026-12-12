import type { PublicPost } from '#lib/server/db/schema.ts';
import { serviceClient } from '#lib/server/db/service.ts';
import { sanitizeStoryHtml } from '#lib/server/utils/sanitize.ts';

export type PostStatus = PublicPost['status'];

/** What the admin sees: the public post plus the author's email for feedback */
export type AdminPost = PublicPost & { authorEmail: string | null };

// Everything except edit_token_hash, which the admin never needs
const COLUMNS =
	'id, slug, title, content, author_name, author_email, status, like_count, created_at, updated_at';

type Row = {
	id: string;
	slug: string;
	title: string;
	content: string;
	author_name: string | null;
	author_email: string | null;
	status: PostStatus;
	like_count: number;
	created_at: string;
	updated_at: string | null;
};

function toAdminPost(row: Row): AdminPost {
	return {
		id: row.id,
		slug: row.slug,
		title: row.title,
		// Same sanitizing as on the public pages, so the preview matches what readers see
		content: sanitizeStoryHtml(row.content),
		authorName: row.author_name || null,
		authorEmail: row.author_email || null,
		status: row.status,
		likeCount: row.like_count || 0,
		createdAt: new Date(row.created_at),
		updatedAt: row.updated_at ? new Date(row.updated_at) : null
	};
}

/** Open stories oldest first (fair queue), decided ones newest first */
export async function listPosts(status: PostStatus): Promise<AdminPost[]> {
	const { data, error } = await serviceClient()
		.from('posts')
		.select(COLUMNS)
		.eq('status', status)
		.order('created_at', { ascending: status === 'pending' });
	if (error) throw new Error(`Loading ${status} posts failed: ${error.message}`);
	return (data as Row[]).map(toAdminPost);
}

export async function countPosts(): Promise<Record<PostStatus, number>> {
	const statuses: PostStatus[] = ['pending', 'approved', 'rejected'];
	const counts = await Promise.all(
		statuses.map(async (status) => {
			const { count, error } = await serviceClient()
				.from('posts')
				.select('id', { count: 'exact', head: true })
				.eq('status', status);
			if (error) throw new Error(`Counting ${status} posts failed: ${error.message}`);
			return [status, count ?? 0] as const;
		})
	);
	return Object.fromEntries(counts) as Record<PostStatus, number>;
}

/** Only changes the status; returns false if the story no longer exists */
export async function setPostStatus(id: string, status: PostStatus): Promise<boolean> {
	const { data, error } = await serviceClient()
		.from('posts')
		.update({ status })
		.eq('id', id)
		.select('id');
	if (error) throw new Error(`Setting post ${id} to ${status} failed: ${error.message}`);
	return data.length === 1;
}

export async function getPost(id: string): Promise<AdminPost | null> {
	const { data, error } = await serviceClient()
		.from('posts')
		.select(COLUMNS)
		.eq('id', id)
		.maybeSingle();
	if (error) throw new Error(`Loading post ${id} failed: ${error.message}`);
	return data ? toAdminPost(data as Row) : null;
}

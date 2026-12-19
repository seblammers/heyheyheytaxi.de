import { serviceClient } from '#lib/server/db/service.ts';

export type AnnouncementStatus = 'draft' | 'ready';

export type AdminAnnouncement = {
	id: string;
	title: string;
	body: string;
	linkUrl: string | null;
	status: AnnouncementStatus;
	readyAt: Date | null;
	createdAt: Date;
	updatedAt: Date | null;
};

export type AnnouncementInput = { title: string; body: string; linkUrl: string | null };

type Row = {
	id: string;
	title: string;
	body: string;
	link_url: string | null;
	status: AnnouncementStatus;
	ready_at: string | null;
	created_at: string;
	updated_at: string | null;
};

const TABLE = 'announcements';
const COLUMNS = 'id, title, body, link_url, status, ready_at, created_at, updated_at';

function toAnnouncement(row: Row): AdminAnnouncement {
	return {
		id: row.id,
		title: row.title,
		body: row.body,
		linkUrl: row.link_url,
		status: row.status,
		readyAt: row.ready_at ? new Date(row.ready_at) : null,
		createdAt: new Date(row.created_at),
		updatedAt: row.updated_at ? new Date(row.updated_at) : null
	};
}

function fail(action: string, message: string): never {
	throw new Error(`[admin] ${action} failed: ${message}`);
}

export async function listAnnouncements(): Promise<AdminAnnouncement[]> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select(COLUMNS)
		.order('created_at', { ascending: false });
	if (error) fail('Loading announcements', error.message);
	return (data as Row[]).map(toAnnouncement);
}

export async function getAnnouncement(id: string): Promise<AdminAnnouncement | null> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select(COLUMNS)
		.eq('id', id)
		.maybeSingle();
	if (error) fail('Loading announcement', error.message);
	return data ? toAnnouncement(data as Row) : null;
}

/** Only released announcements are public (the Instagram image route) */
export async function getReadyAnnouncement(id: string): Promise<AdminAnnouncement | null> {
	const announcement = await getAnnouncement(id);
	return announcement?.status === 'ready' ? announcement : null;
}

/**
 * Zero-based place of an announcement in creation order, drafts included, so the
 * logo pose is already known in the preview. Deleting an older announcement shifts
 * the later ones; images already posted keep their pose, as Instagram has a copy.
 */
export async function announcementSequence(id: string): Promise<number> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select('id')
		.order('created_at')
		.order('id');
	if (error) fail('Loading announcement order', error.message);
	const index = (data as { id: string }[]).findIndex((row) => row.id === id);
	if (index === -1) fail('Loading announcement order', `${id} not found`);
	return index;
}

export async function createAnnouncement(input: AnnouncementInput): Promise<string> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.insert({ title: input.title, body: input.body, link_url: input.linkUrl })
		.select('id')
		.single();
	if (error) fail('Creating announcement', error.message);
	return data.id as string;
}

/** Edits only drafts: a released text may already be on some platforms */
export async function updateDraft(id: string, input: AnnouncementInput): Promise<boolean> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.update({
			title: input.title,
			body: input.body,
			link_url: input.linkUrl,
			updated_at: new Date().toISOString()
		})
		.eq('id', id)
		.eq('status', 'draft')
		.select('id');
	if (error) fail('Updating announcement', error.message);
	return data.length === 1;
}

/** draft → ready; the next posting run queues it, the delay counts from there */
export async function releaseAnnouncement(id: string): Promise<boolean> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.update({ status: 'ready', ready_at: new Date().toISOString() })
		.eq('id', id)
		.eq('status', 'draft')
		.select('id');
	if (error) fail('Releasing announcement', error.message);
	return data.length === 1;
}

/** ready → draft; the caller removes unsent deliveries */
export async function withdrawAnnouncement(id: string): Promise<boolean> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.update({ status: 'draft', ready_at: null })
		.eq('id', id)
		.eq('status', 'ready')
		.select('id');
	if (error) fail('Withdrawing announcement', error.message);
	return data.length === 1;
}

export async function deleteDraft(id: string): Promise<boolean> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.delete()
		.eq('id', id)
		.eq('status', 'draft')
		.select('id');
	if (error) fail('Deleting announcement', error.message);
	return data.length === 1;
}

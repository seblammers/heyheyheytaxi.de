import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { announcements as table, type Announcement } from '#lib/server/db/schema.ts';

export type AnnouncementStatus = Announcement['status'];

export type AdminAnnouncement = Announcement;

export type AnnouncementInput = { title: string; body: string; linkUrl: string | null };

/** True if exactly one row changed; the WHERE clauses guard the allowed status */
const changedOne = (rows: unknown[]) => rows.length === 1;

export async function listAnnouncements(): Promise<AdminAnnouncement[]> {
	return db().select().from(table).orderBy(desc(table.createdAt));
}

export async function getAnnouncement(id: string): Promise<AdminAnnouncement | null> {
	const [row] = await db().select().from(table).where(eq(table.id, id)).limit(1);
	return row ?? null;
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
	const rows = await db()
		.select({ id: table.id })
		.from(table)
		.orderBy(asc(table.createdAt), asc(table.id));
	const index = rows.findIndex((row) => row.id === id);
	if (index === -1) throw new Error(`[admin] Loading announcement order failed: ${id} not found`);
	return index;
}

export async function createAnnouncement(input: AnnouncementInput): Promise<string> {
	const [row] = await db().insert(table).values(input).returning({ id: table.id });
	return row.id;
}

/** Edits only drafts: a released text may already be on some platforms */
export async function updateDraft(id: string, input: AnnouncementInput): Promise<boolean> {
	return changedOne(
		await db()
			.update(table)
			.set({ ...input, updatedAt: new Date() })
			.where(and(eq(table.id, id), eq(table.status, 'draft')))
			.returning({ id: table.id })
	);
}

/** draft → ready; the next posting run queues it, the delay counts from there */
export async function releaseAnnouncement(id: string): Promise<boolean> {
	return changedOne(
		await db()
			.update(table)
			.set({ status: 'ready', readyAt: new Date() })
			.where(and(eq(table.id, id), eq(table.status, 'draft')))
			.returning({ id: table.id })
	);
}

/** ready → draft; the caller removes unsent deliveries */
export async function withdrawAnnouncement(id: string): Promise<boolean> {
	return changedOne(
		await db()
			.update(table)
			.set({ status: 'draft', readyAt: null })
			.where(and(eq(table.id, id), eq(table.status, 'ready')))
			.returning({ id: table.id })
	);
}

export async function deleteDraft(id: string): Promise<boolean> {
	return changedOne(
		await db()
			.delete(table)
			.where(and(eq(table.id, id), eq(table.status, 'draft')))
			.returning({ id: table.id })
	);
}

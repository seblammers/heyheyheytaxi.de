import { and, asc, desc, eq, inArray, lt, lte, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { socialDeliveries as table, type SocialDelivery } from '#lib/server/db/schema.ts';
import { deliveryActions, deliveryPatch, type DeliveryAction } from './rules.ts';
import type { SocialItem, SocialPlatform, SocialSource } from './types.ts';

export type { SocialDelivery };

type Key = Pick<SocialDelivery, 'site' | 'postId' | 'platform'>;

/** Columns the dispatcher may update */
type Patch = Partial<
	Pick<
		SocialDelivery,
		| 'status'
		| 'attempts'
		| 'lastError'
		| 'nextAttemptAt'
		| 'claimedAt'
		| 'sentAt'
		| 'externalId'
		| 'externalUrl'
	>
>;

function byKey(key: Key) {
	return and(
		eq(table.site, key.site),
		eq(table.postId, key.postId),
		eq(table.platform, key.platform)
	);
}

/** IDs of all items of one source that already have a row for this platform */
export async function knownPostIds(
	site: string,
	platform: SocialPlatform,
	source: SocialSource
): Promise<Set<string>> {
	const rows = await db()
		.select({ postId: table.postId })
		.from(table)
		.where(and(eq(table.site, site), eq(table.platform, platform), eq(table.source, source)));
	return new Set(rows.map((row) => row.postId));
}

/** Insert rows; existing ones are left alone, so concurrent runs can't overwrite state */
export async function insertDeliveries(
	site: string,
	platform: SocialPlatform,
	items: SocialItem[],
	status: Extract<SocialDelivery['status'], 'pending' | 'skipped'>
): Promise<void> {
	if (!items.length) return;
	await db()
		.insert(table)
		.values(
			items.map((item) => ({
				site,
				platform,
				status,
				source: item.kind,
				postId: item.id,
				slug: item.slug
			}))
		)
		.onConflictDoNothing({ target: [table.site, table.postId, table.platform] });
}

/** Pending rows that are due and past the posting delay, first seen first */
export async function dueDeliveries(
	site: string,
	platform: SocialPlatform,
	{ delayMinutes, limit, now = new Date() }: { delayMinutes: number; limit: number; now?: Date }
): Promise<SocialDelivery[]> {
	const seenBefore = new Date(now.getTime() - delayMinutes * 60_000);
	return db()
		.select()
		.from(table)
		.where(
			and(
				eq(table.site, site),
				eq(table.platform, platform),
				eq(table.status, 'pending'),
				lte(table.nextAttemptAt, now),
				lte(table.createdAt, seenBefore)
			)
		)
		.orderBy(asc(table.createdAt), asc(table.postId))
		.limit(limit);
}

/**
 * Atomically moves a row from pending to sending. A single UPDATE … WHERE
 * status = 'pending', so only one run (overlapping or not) wins.
 */
export async function claimDelivery(key: Key, now = new Date()): Promise<boolean> {
	const claimed = await db()
		.update(table)
		.set({ status: 'sending', claimedAt: now })
		.where(and(byKey(key), eq(table.status, 'pending')))
		.returning({ postId: table.postId });
	return claimed.length === 1;
}

export async function updateDelivery(key: Key, patch: Patch): Promise<void> {
	await db().update(table).set(patch).where(byKey(key));
}

/** Rows a crashed run left in `sending` */
export async function staleSending(
	site: string,
	platform: SocialPlatform,
	olderThan: Date
): Promise<SocialDelivery[]> {
	return db()
		.select()
		.from(table)
		.where(
			and(
				eq(table.site, site),
				eq(table.platform, platform),
				eq(table.status, 'sending'),
				lt(table.claimedAt, olderThan)
			)
		);
}

// --- Admin (plans/admin-plan.md §4, plans/supabase-to-postgres_v1.md §4) ---

export async function deliveriesForPost(site: string, postId: string): Promise<SocialDelivery[]> {
	return db()
		.select()
		.from(table)
		.where(and(eq(table.site, site), eq(table.postId, postId)))
		.orderBy(asc(table.platform));
}

/** Rows that need attention or are about to go out, newest first */
export async function openDeliveries(site: string): Promise<SocialDelivery[]> {
	return db()
		.select()
		.from(table)
		.where(and(eq(table.site, site), inArray(table.status, ['failed', 'sending', 'pending'])))
		.orderBy(desc(table.createdAt))
		.limit(100);
}

/** Finished rows (sent or skipped), most recent first */
export async function recentDeliveries(site: string): Promise<SocialDelivery[]> {
	return db()
		.select()
		.from(table)
		.where(and(eq(table.site, site), inArray(table.status, ['sent', 'skipped'])))
		.orderBy(desc(sql`coalesce(${table.sentAt}, ${table.createdAt})`))
		.limit(100);
}

/**
 * Applies an admin action (retry, skip, mark as sent). The WHERE clause repeats
 * the allowed source states, so a row that changed in the meantime (e.g. a run
 * claimed it) is left alone and the caller gets false.
 */
export async function applyDeliveryAction(
	key: Key,
	action: DeliveryAction,
	options: { externalUrl?: string | null } = {}
): Promise<boolean> {
	const changed = await db()
		.update(table)
		.set(deliveryPatch(action, options))
		.where(and(byKey(key), inArray(table.status, [...deliveryActions[action]])))
		.returning({ postId: table.postId });
	return changed.length === 1;
}

/**
 * Removes the not-yet-sent rows of a withdrawn announcement, so releasing it again
 * queues fresh rows (with a fresh delay). Sent rows stay as the record of what went out.
 */
export async function deleteUnsentDeliveries(site: string, postId: string): Promise<void> {
	await db()
		.delete(table)
		.where(
			and(
				eq(table.site, site),
				eq(table.postId, postId),
				inArray(table.status, ['pending', 'failed', 'skipped'])
			)
		);
}

/** All deliveries of one source on this site, e.g. for the announcement list */
export async function deliveriesForSource(
	site: string,
	source: SocialSource
): Promise<SocialDelivery[]> {
	return db()
		.select()
		.from(table)
		.where(and(eq(table.site, site), eq(table.source, source)))
		.orderBy(asc(table.platform));
}

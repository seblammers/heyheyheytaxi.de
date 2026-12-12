import type { SocialStatus } from '#lib/server/db/schema.ts';
import { serviceClient } from '#lib/server/db/service.ts';
import type { SocialItem, SocialPlatform, SocialSource } from './types.ts';

const TABLE = 'social_deliveries';

/** Row as returned by PostgREST (snake_case, timestamps as strings) */
export type DeliveryRow = {
	site: string;
	post_id: string;
	platform: SocialPlatform;
	source: SocialSource;
	status: SocialStatus;
	slug: string;
	attempts: number;
	claimed_at: string | null;
	created_at: string;
};

type Key = Pick<DeliveryRow, 'site' | 'post_id' | 'platform'>;

/** Columns that may be updated, in database naming */
type Patch = Partial<{
	status: SocialStatus;
	attempts: number;
	last_error: string | null;
	next_attempt_at: string;
	claimed_at: string | null;
	sent_at: string;
	external_id: string;
	external_url: string | null;
}>;

const ROW_COLUMNS =
	'site, post_id, platform, source, status, slug, attempts, claimed_at, created_at';

function fail(action: string, message: string): never {
	throw new Error(`[social] ${action} failed: ${message}`);
}

function updateByKey(key: Key, patch: Patch) {
	return serviceClient()
		.from(TABLE)
		.update(patch)
		.eq('site', key.site)
		.eq('post_id', key.post_id)
		.eq('platform', key.platform);
}

/** IDs of all items of one source that already have a row for this platform */
export async function knownPostIds(
	site: string,
	platform: SocialPlatform,
	source: SocialSource
): Promise<Set<string>> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select('post_id')
		.eq('site', site)
		.eq('platform', platform)
		.eq('source', source);
	if (error) fail('Loading deliveries', error.message);
	return new Set(data.map((row) => row.post_id as string));
}

/** Insert rows; existing ones are left alone, so concurrent runs can't overwrite state */
export async function insertDeliveries(
	site: string,
	platform: SocialPlatform,
	items: SocialItem[],
	status: Extract<SocialStatus, 'pending' | 'skipped'>
): Promise<void> {
	if (!items.length) return;
	const rows = items.map((item) => ({
		site,
		platform,
		status,
		source: item.kind,
		post_id: item.id,
		slug: item.slug
	}));
	const { error } = await serviceClient()
		.from(TABLE)
		.upsert(rows, { onConflict: 'site,post_id,platform', ignoreDuplicates: true });
	if (error) fail('Inserting deliveries', error.message);
}

/** Pending rows that are due and past the posting delay, first seen first */
export async function dueDeliveries(
	site: string,
	platform: SocialPlatform,
	{ delayMinutes, limit, now = new Date() }: { delayMinutes: number; limit: number; now?: Date }
): Promise<DeliveryRow[]> {
	const seenBefore = new Date(now.getTime() - delayMinutes * 60_000).toISOString();
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select(ROW_COLUMNS)
		.eq('site', site)
		.eq('platform', platform)
		.eq('status', 'pending')
		.lte('next_attempt_at', now.toISOString())
		.lte('created_at', seenBefore)
		.order('created_at', { ascending: true })
		.order('post_id', { ascending: true })
		.limit(limit);
	if (error) fail('Loading due deliveries', error.message);
	return data as DeliveryRow[];
}

/**
 * Atomically moves a row from pending to sending. A single UPDATE … WHERE
 * status = 'pending', so only one run (dev or prod, overlapping or not) wins.
 */
export async function claimDelivery(key: Key, now = new Date()): Promise<boolean> {
	const { data, error } = await updateByKey(key, {
		status: 'sending',
		claimed_at: now.toISOString()
	})
		.eq('status', 'pending')
		.select('post_id');
	if (error) fail('Claiming delivery', error.message);
	return data.length === 1;
}

export async function updateDelivery(key: Key, patch: Patch): Promise<void> {
	const { error } = await updateByKey(key, patch);
	if (error) fail('Updating delivery', error.message);
}

/** Rows a crashed run left in `sending` */
export async function staleSending(
	site: string,
	platform: SocialPlatform,
	olderThan: Date
): Promise<DeliveryRow[]> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select(ROW_COLUMNS)
		.eq('site', site)
		.eq('platform', platform)
		.eq('status', 'sending')
		.lt('claimed_at', olderThan.toISOString());
	if (error) fail('Loading stale deliveries', error.message);
	return data as DeliveryRow[];
}

// --- Admin (plans/admin-plan.md §4) ---

/** Everything the admin shows about a delivery */
export type DeliveryDetails = DeliveryRow & {
	external_url: string | null;
	last_error: string | null;
	next_attempt_at: string;
	sent_at: string | null;
};

const DETAIL_COLUMNS = `${ROW_COLUMNS}, external_url, last_error, next_attempt_at, sent_at`;

export async function deliveriesForPost(site: string, postId: string): Promise<DeliveryDetails[]> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select(DETAIL_COLUMNS)
		.eq('site', site)
		.eq('post_id', postId)
		.order('platform');
	if (error) fail('Loading deliveries for post', error.message);
	return data as DeliveryDetails[];
}

/** Rows that need attention or are about to go out, newest first */
export async function openDeliveries(site: string): Promise<DeliveryDetails[]> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select(DETAIL_COLUMNS)
		.eq('site', site)
		.in('status', ['failed', 'sending', 'pending'])
		.order('created_at', { ascending: false })
		.limit(100);
	if (error) fail('Loading open deliveries', error.message);
	return data as DeliveryDetails[];
}

/**
 * Queues a failed or skipped row again, due right away (the posting delay counts
 * from first sight, which lies in the past). Only from those two states, so a
 * click can never re-send something that was sent or is being sent.
 */
export async function requeueDelivery(key: Key): Promise<boolean> {
	const { data, error } = await updateByKey(key, {
		status: 'pending',
		next_attempt_at: new Date().toISOString(),
		claimed_at: null
	})
		.in('status', ['failed', 'skipped'])
		.select('post_id');
	if (error) fail('Requeueing delivery', error.message);
	return data.length === 1;
}

/**
 * Removes the not-yet-sent rows of a withdrawn announcement, so releasing it again
 * queues fresh rows (with a fresh delay). Sent rows stay as the record of what went out.
 */
export async function deleteUnsentDeliveries(site: string, postId: string): Promise<void> {
	const { error } = await serviceClient()
		.from(TABLE)
		.delete()
		.eq('site', site)
		.eq('post_id', postId)
		.in('status', ['pending', 'failed', 'skipped']);
	if (error) fail('Deleting unsent deliveries', error.message);
}

/** All deliveries of one source on this site, e.g. for the announcement list */
export async function deliveriesForSource(
	site: string,
	source: SocialSource
): Promise<DeliveryDetails[]> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select(DETAIL_COLUMNS)
		.eq('site', site)
		.eq('source', source)
		.order('platform');
	if (error) fail('Loading deliveries for source', error.message);
	return data as DeliveryDetails[];
}

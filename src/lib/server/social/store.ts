import type { SocialStatus } from '#lib/server/db/schema.ts';
import { serviceClient } from '#lib/server/db/service.ts';
import type { SocialPlatform, SocialStory } from './types.ts';

const TABLE = 'social_deliveries';

/** Row as returned by PostgREST (snake_case, timestamps as strings) */
export type DeliveryRow = {
	site: string;
	post_id: string;
	platform: SocialPlatform;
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

const ROW_COLUMNS = 'site, post_id, platform, status, slug, attempts, claimed_at, created_at';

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

/** IDs of all stories that already have a row for this platform */
export async function knownPostIds(site: string, platform: SocialPlatform): Promise<Set<string>> {
	const { data, error } = await serviceClient()
		.from(TABLE)
		.select('post_id')
		.eq('site', site)
		.eq('platform', platform);
	if (error) fail('Loading deliveries', error.message);
	return new Set(data.map((row) => row.post_id as string));
}

/** Insert rows; existing ones are left alone, so concurrent runs can't overwrite state */
export async function insertDeliveries(
	site: string,
	platform: SocialPlatform,
	stories: SocialStory[],
	status: Extract<SocialStatus, 'pending' | 'skipped'>
): Promise<void> {
	if (!stories.length) return;
	const rows = stories.map((story) => ({
		site,
		platform,
		status,
		post_id: story.id,
		slug: story.slug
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

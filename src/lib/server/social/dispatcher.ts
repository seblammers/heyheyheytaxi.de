import { adapters } from './adapters/index.ts';
import { sendAlert } from './alert.ts';
import { enabledPlatforms, socialConfig } from './config.ts';
import {
	REQUEUE_DELAY_MS,
	STALE_SENDING_MS,
	errorMessage,
	failureOutcome,
	scrubError
} from './rules.ts';
import { getItemForPosting, getPostableItems, type PostingState } from './source.ts';
import * as store from './store.ts';
import type { Adapter, PreflightOptions, SocialItem, SocialPlatform } from './types.ts';

/** Politeness pause between two posts on the same platform */
const PAUSE_MS = 1_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type PlatformSummary = {
	seeded: number;
	queued: number;
	sent: string[];
	retried: string[];
	failed: string[];
	skipped: string[];
	requeued: string[];
	/** Dry runs only */
	due?: string[];
	preview?: { slug: string; text: string; length: number };
	preflight?: unknown;
};

export type RunSummary = {
	mode: 'dry' | 'live';
	site: string;
	misconfigured: string[];
	platforms: Partial<Record<SocialPlatform, PlatformSummary | { error: string }>>;
};

export type RunOptions = { dry: boolean } & PreflightOptions;

/** All secrets of all adapters, so no error message can leak any of them */
function allSecrets(): string[] {
	return Object.values(adapters).flatMap((adapter) => adapter.secrets);
}

/**
 * Adds rows for postable items without one.
 * - Stories: a platform's first run marks all of them `skipped`, so enabling a
 *   platform never posts the backlog.
 * - Announcements: no seeding, always `pending`. getPostableItems() only returns
 *   those released in the last 24 h, which keeps old ones off newly enabled platforms.
 *   (Seeding would skip the very first announcement, see plans/admin-progress.md.)
 */
async function ingest(
	adapter: Adapter,
	items: SocialItem[],
	summary: PlatformSummary,
	dry: boolean
) {
	for (const source of ['story', 'announcement'] as const) {
		const known = await store.knownPostIds(socialConfig.site, adapter.name, source);
		const unseen = items.filter((item) => item.kind === source && !known.has(item.id));
		const seeding = source === 'story' && known.size === 0;

		if (seeding) summary.seeded += unseen.length;
		else summary.queued += unseen.length;
		if (!dry) {
			await store.insertDeliveries(
				socialConfig.site,
				adapter.name,
				unseen,
				seeding ? 'skipped' : 'pending'
			);
		}
	}
}

/** "Geschichte: slug" / "Ankündigung: title" for alert emails */
function itemLine(row: store.DeliveryRow): string {
	return `${row.source === 'announcement' ? 'Ankündigung' : 'Geschichte'}: ${row.slug}`;
}

/** A run that crashed mid-publish may or may not have posted: a human has to check */
async function failStaleClaims(adapter: Adapter, summary: PlatformSummary) {
	const olderThan = new Date(Date.now() - STALE_SENDING_MS);
	for (const row of await store.staleSending(socialConfig.site, adapter.name, olderThan)) {
		await store.updateDelivery(row, {
			status: 'failed',
			last_error: 'Interrupted while sending, check the platform manually',
			claimed_at: null
		});
		summary.failed.push(row.slug);
		await sendAlert(`${adapter.name}: Senden unterbrochen`, [
			`Plattform: ${adapter.name}`,
			itemLine(row),
			'',
			'Ein Lauf ist beim Posten abgebrochen. Bitte prüfen, ob der Post erschienen ist.',
			'Wenn nicht: Zeile in social_deliveries auf status = pending setzen.'
		]);
	}
}

async function deliver(adapter: Adapter, row: store.DeliveryRow, summary: PlatformSummary) {
	if (!(await store.claimDelivery(row))) return; // another run has it

	let current: PostingState;
	try {
		current = await getItemForPosting(row.source, row.post_id);
	} catch (error) {
		// Nothing was posted yet, so release the claim instead of leaving it stale
		await store.updateDelivery(row, { status: 'pending', claimed_at: null });
		throw error;
	}

	if (current.state === 'deleted') {
		await store.updateDelivery(row, { status: 'skipped', last_error: 'Deleted' });
		summary.skipped.push(row.slug);
		return;
	}
	if (current.state === 'unapproved' && row.source === 'announcement') {
		// Withdrawn by hand (the admin deletes unsent rows instead): don't post it
		await store.updateDelivery(row, { status: 'skipped', last_error: 'Withdrawn' });
		summary.skipped.push(row.slug);
		return;
	}
	if (current.state === 'unapproved') {
		// Edited and waiting for re-moderation: post once it's approved again
		await store.updateDelivery(row, {
			status: 'pending',
			claimed_at: null,
			next_attempt_at: new Date(Date.now() + REQUEUE_DELAY_MS).toISOString()
		});
		summary.requeued.push(row.slug);
		return;
	}

	try {
		const result = await adapter.publish(current.item);
		await store.updateDelivery(row, {
			status: 'sent',
			external_id: result.externalId,
			external_url: result.externalUrl ?? null,
			sent_at: new Date().toISOString(),
			claimed_at: null,
			last_error: null
		});
		summary.sent.push(row.slug);
		console.log(`[social] ${adapter.name} posted ${row.slug}: ${result.externalUrl ?? ''}`);
	} catch (error) {
		const outcome = failureOutcome(error, {
			attempts: row.attempts,
			maxAttempts: socialConfig.maxAttempts,
			secrets: allSecrets()
		});
		await store.updateDelivery(row, {
			status: outcome.status,
			attempts: outcome.attempts,
			last_error: outcome.lastError,
			next_attempt_at: outcome.nextAttemptAt.toISOString(),
			claimed_at: null
		});
		console.error(`[social] ${adapter.name} ${row.slug} → ${outcome.status}: ${outcome.lastError}`);

		if (outcome.status === 'failed') {
			summary.failed.push(row.slug);
			await sendAlert(`${adapter.name}: Post fehlgeschlagen`, [
				`Plattform: ${adapter.name}`,
				itemLine(row),
				`Versuche: ${outcome.attempts}`,
				`Fehler: ${outcome.lastError}`,
				'',
				'Erneut versuchen: Zeile in social_deliveries auf status = pending setzen.'
			]);
		} else if (outcome.status === 'skipped') {
			summary.skipped.push(row.slug);
		} else {
			summary.retried.push(row.slug);
		}
	}
}

async function runPlatform(
	adapter: Adapter,
	items: SocialItem[],
	options: RunOptions
): Promise<PlatformSummary> {
	const summary: PlatformSummary = {
		seeded: 0,
		queued: 0,
		sent: [],
		retried: [],
		failed: [],
		skipped: [],
		requeued: []
	};

	await ingest(adapter, items, summary, options.dry);

	const due = await store.dueDeliveries(socialConfig.site, adapter.name, {
		delayMinutes: socialConfig.delayMinutes,
		limit: socialConfig.maxPerRun
	});

	if (options.dry) {
		summary.due = due.map((row) => row.slug);
		// Text of the next due item, or of the newest one, so there is always a sample
		const sample = items.find((item) => item.id === due[0]?.post_id) ?? items[items.length - 1];
		if (sample) {
			const text = await adapter.text(sample);
			summary.preview = { slug: sample.slug, text, length: [...text].length };
		}
		try {
			summary.preflight = await adapter.preflight(sample, options);
		} catch (error) {
			summary.preflight = { error: scrubError(errorMessage(error), allSecrets()) };
		}
		return summary;
	}

	await failStaleClaims(adapter, summary);
	for (const [index, row] of due.entries()) {
		if (index > 0) await sleep(PAUSE_MS);
		await deliver(adapter, row, summary);
	}
	return summary;
}

let running = false;

/** One run over all enabled platforms; returns null if a run is already in progress */
export async function runSocialPosting(options: RunOptions): Promise<RunSummary | null> {
	if (running) return null;
	running = true;
	try {
		const { enabled, misconfigured } = enabledPlatforms();
		for (const problem of misconfigured) console.error(`[social] Platform disabled, ${problem}`);

		const items = await getPostableItems();
		const summary: RunSummary = {
			mode: options.dry ? 'dry' : 'live',
			site: socialConfig.site,
			misconfigured,
			platforms: {}
		};

		// Platforms are independent: one failing must not stop the others
		for (const platform of enabled) {
			try {
				summary.platforms[platform] = await runPlatform(adapters[platform], items, options);
			} catch (error) {
				const message = scrubError(errorMessage(error), allSecrets());
				console.error(`[social] ${platform} run failed:`, message);
				summary.platforms[platform] = { error: message };
			}
		}
		return summary;
	} finally {
		running = false;
	}
}

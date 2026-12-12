import { bluesky } from './adapters/bluesky.ts';
import { instagram } from './adapters/instagram.ts';
import { mastodon } from './adapters/mastodon.ts';
import { sendAlert } from './alert.ts';
import { enabledPlatforms, socialConfig } from './config.ts';
import {
	REQUEUE_DELAY_MS,
	STALE_SENDING_MS,
	errorMessage,
	failureOutcome,
	scrubError
} from './rules.ts';
import { getApprovedStories, getStoryForPosting } from './source.ts';
import * as store from './store.ts';
import type { Adapter, PreflightOptions, SocialPlatform, SocialStory } from './types.ts';

const adapters: Record<SocialPlatform, Adapter> = { mastodon, bluesky, instagram };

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
 * Adds rows for approved stories without one. A platform's first run marks all
 * of them `skipped`, so enabling a platform never posts the backlog.
 */
async function ingest(
	adapter: Adapter,
	stories: SocialStory[],
	summary: PlatformSummary,
	dry: boolean
) {
	const known = await store.knownPostIds(socialConfig.site, adapter.name);
	const unseen = stories.filter((story) => !known.has(story.id));
	const seeding = known.size === 0;

	if (seeding) summary.seeded = unseen.length;
	else summary.queued = unseen.length;
	if (!dry) {
		await store.insertDeliveries(
			socialConfig.site,
			adapter.name,
			unseen,
			seeding ? 'skipped' : 'pending'
		);
	}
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
			`Geschichte: ${row.slug}`,
			'',
			'Ein Lauf ist beim Posten abgebrochen. Bitte prüfen, ob der Post erschienen ist.',
			'Wenn nicht: Zeile in social_deliveries auf status = pending setzen.'
		]);
	}
}

async function deliver(adapter: Adapter, row: store.DeliveryRow, summary: PlatformSummary) {
	if (!(await store.claimDelivery(row))) return; // another run has it

	let current: Awaited<ReturnType<typeof getStoryForPosting>>;
	try {
		current = await getStoryForPosting(row.post_id);
	} catch (error) {
		// Nothing was posted yet, so release the claim instead of leaving it stale
		await store.updateDelivery(row, { status: 'pending', claimed_at: null });
		throw error;
	}

	if (current.state === 'deleted') {
		await store.updateDelivery(row, { status: 'skipped', last_error: 'Story deleted' });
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
		const result = await adapter.publish(current.story);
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
				`Geschichte: ${row.slug}`,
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
	stories: SocialStory[],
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

	await ingest(adapter, stories, summary, options.dry);

	const due = await store.dueDeliveries(socialConfig.site, adapter.name, {
		delayMinutes: socialConfig.delayMinutes,
		limit: socialConfig.maxPerRun
	});

	if (options.dry) {
		summary.due = due.map((row) => row.slug);
		// Text of the next due story, or of the newest one, so there is always a sample
		const sample =
			stories.find((story) => story.id === due[0]?.post_id) ?? stories[stories.length - 1];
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

		const stories = await getApprovedStories();
		const summary: RunSummary = {
			mode: options.dry ? 'dry' : 'live',
			site: socialConfig.site,
			misconfigured,
			platforms: {}
		};

		// Platforms are independent: one failing must not stop the others
		for (const platform of enabled) {
			try {
				summary.platforms[platform] = await runPlatform(adapters[platform], stories, options);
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

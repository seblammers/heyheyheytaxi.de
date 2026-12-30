// Delivery state rules. Pure (no $app imports), so they can be unit-tested.
import type { SocialDelivery, SocialStatus } from '#lib/server/db/schema.ts';
import { PermanentError, RetryableError, SkipDelivery } from './types.ts';

const BACKOFF_BASE_MS = 5 * 60 * 1000;
const BACKOFF_CAP_MS = 6 * 60 * 60 * 1000;
const MAX_ERROR_LENGTH = 500;

/** A story waiting for re-moderation is checked again after this */
export const REQUEUE_DELAY_MS = 15 * 60 * 1000;
/** A row still `sending` after this means the run crashed mid-publish */
export const STALE_SENDING_MS = 15 * 60 * 1000;

/** 10 min after the 1st failure, 20 after the 2nd, … capped at 6 h */
export function backoffMs(attempts: number): number {
	return Math.min(BACKOFF_BASE_MS * 2 ** attempts, BACKOFF_CAP_MS);
}

/** Truncates and removes secrets, so tokens never land in the table or in emails */
export function scrubError(message: string, secrets: string[]): string {
	let scrubbed = message;
	for (const secret of secrets) {
		// Short values would mangle normal words; real secrets are long
		if (secret.length >= 8) scrubbed = scrubbed.replaceAll(secret, '***');
	}
	return scrubbed.length > MAX_ERROR_LENGTH
		? `${scrubbed.slice(0, MAX_ERROR_LENGTH - 1)}…`
		: scrubbed;
}

export function errorMessage(error: unknown): string {
	if (error instanceof Error) return `${error.name}: ${error.message}`;
	return String(error);
}

export type FailureOutcome = {
	status: Extract<SocialStatus, 'pending' | 'failed' | 'skipped'>;
	attempts: number;
	lastError: string;
	nextAttemptAt: Date;
};

/** Maps a publish error to the delivery row update (see plan §5, rule 6) */
export function failureOutcome(
	error: unknown,
	{
		attempts,
		maxAttempts,
		secrets,
		now = new Date()
	}: { attempts: number; maxAttempts: number; secrets: string[]; now?: Date }
): FailureOutcome {
	const lastError = scrubError(errorMessage(error), secrets);

	if (error instanceof SkipDelivery) {
		return { status: 'skipped', attempts, lastError, nextAttemptAt: now };
	}

	const nextAttempts = attempts + 1;
	if (error instanceof PermanentError || nextAttempts >= maxAttempts) {
		return { status: 'failed', attempts: nextAttempts, lastError, nextAttemptAt: now };
	}

	const delay =
		error instanceof RetryableError && error.retryAfterMs !== undefined
			? error.retryAfterMs
			: backoffMs(nextAttempts);
	return {
		status: 'pending',
		attempts: nextAttempts,
		lastError,
		nextAttemptAt: new Date(now.getTime() + delay)
	};
}

// --- Manual changes in the admin (plans/supabase-to-postgres_v1.md §4) ---

/**
 * What an admin may do with a delivery, and from which states. `sending` is never a
 * source: the dispatcher turns a stuck row into `failed` itself after STALE_SENDING_MS.
 * Nothing leaves `sent`, so a click can never post something twice.
 */
export const deliveryActions = {
	/** "Erneut versuchen" / "Doch posten": due right away (the delay counts from first sight) */
	retry: ['failed', 'skipped'],
	/** "Nicht posten" */
	skip: ['pending', 'failed'],
	/** "Als gepostet markieren": an interrupted run did post, or it was posted by hand */
	markSent: ['failed']
} as const satisfies Record<string, readonly SocialStatus[]>;

export type DeliveryAction = keyof typeof deliveryActions;

export function canApply(action: DeliveryAction, status: SocialStatus): boolean {
	return (deliveryActions[action] as readonly SocialStatus[]).includes(status);
}

export type DeliveryPatch = Partial<
	Pick<
		SocialDelivery,
		'status' | 'nextAttemptAt' | 'claimedAt' | 'lastError' | 'sentAt' | 'externalUrl'
	>
>;

/** Row update for an admin action; the caller restricts it to deliveryActions[action] */
export function deliveryPatch(
	action: DeliveryAction,
	{ now = new Date(), externalUrl = null }: { now?: Date; externalUrl?: string | null } = {}
): DeliveryPatch {
	switch (action) {
		case 'retry':
			return { status: 'pending', nextAttemptAt: now, claimedAt: null };
		case 'skip':
			return { status: 'skipped', lastError: 'Skipped by admin', claimedAt: null };
		case 'markSent':
			return { status: 'sent', sentAt: now, externalUrl, lastError: null, claimedAt: null };
	}
}

/** Retry-After is either seconds or an HTTP date */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
	if (!value) return undefined;
	const seconds = Number(value);
	if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
	const date = Date.parse(value);
	return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

/**
 * Error for a failed HTTP response: 408/429/5xx are temporary, other 4xx are not
 * (bad token, validation). `detail` is a short excerpt of the response body.
 */
export function httpError(
	platform: string,
	status: number,
	detail: string,
	retryAfter: string | null = null
): PermanentError | RetryableError {
	const message = `${platform} HTTP ${status}: ${detail.slice(0, 300)}`;
	if (status === 408 || status === 429 || status >= 500) {
		return new RetryableError(message, parseRetryAfter(retryAfter));
	}
	return new PermanentError(message);
}

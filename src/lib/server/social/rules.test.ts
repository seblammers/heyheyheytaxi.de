import { describe, expect, it } from 'vitest';
import {
	backoffMs,
	canApply,
	deliveryPatch,
	failureOutcome,
	httpError,
	parseRetryAfter,
	scrubError
} from './rules.ts';
import { PermanentError, RetryableError, SkipDelivery } from './types.ts';

const now = new Date('2026-12-12T12:00:00Z');
const minutes = (date: Date) => (date.getTime() - now.getTime()) / 60_000;
const base = { attempts: 0, maxAttempts: 5, secrets: [], now };

describe('backoffMs', () => {
	it('doubles and caps at 6 hours', () => {
		expect(backoffMs(1)).toBe(10 * 60_000);
		expect(backoffMs(2)).toBe(20 * 60_000);
		expect(backoffMs(20)).toBe(6 * 60 * 60_000);
	});
});

describe('failureOutcome', () => {
	it('retries temporary errors with backoff', () => {
		const outcome = failureOutcome(new Error('network down'), base);
		expect(outcome.status).toBe('pending');
		expect(outcome.attempts).toBe(1);
		expect(minutes(outcome.nextAttemptAt)).toBe(10);
	});

	it('fails permanent errors immediately', () => {
		const outcome = failureOutcome(new PermanentError('401'), base);
		expect(outcome.status).toBe('failed');
		expect(outcome.lastError).toBe('PermanentError: 401');
	});

	it('fails after the last attempt', () => {
		const outcome = failureOutcome(new Error('still down'), { ...base, attempts: 4 });
		expect(outcome.status).toBe('failed');
		expect(outcome.attempts).toBe(5);
	});

	it('skips without counting an attempt', () => {
		const outcome = failureOutcome(new SkipDelivery('no image'), base);
		expect(outcome).toMatchObject({ status: 'skipped', attempts: 0 });
	});

	it('honours Retry-After', () => {
		const outcome = failureOutcome(new RetryableError('429', 90_000), base);
		expect(minutes(outcome.nextAttemptAt)).toBe(1.5);
	});

	it('removes secrets from the stored error', () => {
		const outcome = failureOutcome(new Error('bad token abcdefgh12345'), {
			...base,
			secrets: ['abcdefgh12345', 'short']
		});
		expect(outcome.lastError).toBe('Error: bad token ***');
	});
});

describe('scrubError', () => {
	it('truncates long messages', () => {
		expect(scrubError('x'.repeat(600), [])).toHaveLength(500);
	});
});

describe('httpError', () => {
	it('treats 429 and 5xx as temporary, other 4xx as permanent', () => {
		expect(httpError('mastodon', 429, '', '30')).toBeInstanceOf(RetryableError);
		expect(httpError('mastodon', 503, '')).toBeInstanceOf(RetryableError);
		expect(httpError('mastodon', 401, '')).toBeInstanceOf(PermanentError);
		expect(httpError('mastodon', 422, '')).toBeInstanceOf(PermanentError);
	});

	it('passes Retry-After on', () => {
		const error = httpError('mastodon', 429, '', '30') as RetryableError;
		expect(error.retryAfterMs).toBe(30_000);
	});
});

describe('parseRetryAfter', () => {
	it('reads seconds and HTTP dates', () => {
		expect(parseRetryAfter('120')).toBe(120_000);
		expect(parseRetryAfter('Sat, 12 Dec 2026 12:01:00 GMT', now.getTime())).toBe(60_000);
		expect(parseRetryAfter(null)).toBeUndefined();
		expect(parseRetryAfter('soon')).toBeUndefined();
	});
});

describe('admin delivery actions', () => {
	it('never touches sent or sending rows', () => {
		for (const action of ['retry', 'skip', 'markSent'] as const) {
			expect(canApply(action, 'sent')).toBe(false);
			expect(canApply(action, 'sending')).toBe(false);
		}
	});

	it('allows each action only from its source states', () => {
		expect(canApply('retry', 'failed')).toBe(true);
		expect(canApply('retry', 'skipped')).toBe(true);
		expect(canApply('retry', 'pending')).toBe(false);
		expect(canApply('skip', 'pending')).toBe(true);
		expect(canApply('skip', 'failed')).toBe(true);
		expect(canApply('skip', 'skipped')).toBe(false);
		expect(canApply('markSent', 'failed')).toBe(true);
		expect(canApply('markSent', 'pending')).toBe(false);
	});

	it('makes a retried row due now and releases the claim', () => {
		expect(deliveryPatch('retry', { now })).toEqual({
			status: 'pending',
			nextAttemptAt: now,
			claimedAt: null
		});
	});

	it('marks a row as sent with the optional link and clears the error', () => {
		const url = 'https://cultur.social/@heyheyheytaxi/1';
		expect(deliveryPatch('markSent', { now, externalUrl: url })).toMatchObject({
			status: 'sent',
			sentAt: now,
			externalUrl: url,
			lastError: null
		});
	});
});

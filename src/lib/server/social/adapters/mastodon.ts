import { mastodonConfig, socialConfig } from '../config.ts';
import { httpError } from '../rules.ts';
import { MASTODON_DEFAULT_LIMIT, mastodonText } from '#lib/utils/social-text.ts';
import type { Adapter, SocialItem } from '../types.ts';

const TIMEOUT_MS = 20_000;

let charLimit: number | undefined;

async function request(path: string, init: RequestInit = {}): Promise<Response> {
	return fetch(`${mastodonConfig.url}${path}`, {
		...init,
		headers: {
			Authorization: `Bearer ${mastodonConfig.token}`,
			'Content-Type': 'application/json',
			...init.headers
		},
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		throw httpError(
			'mastodon',
			response.status,
			await response.text(),
			response.headers.get('retry-after')
		);
	}
	return response.json() as Promise<T>;
}

/** The instance's limit (cultur.social: 500); cached, falls back to Mastodon's default */
async function maxCharacters(): Promise<number> {
	if (charLimit) return charLimit;
	try {
		const instance = await json<{ configuration?: { statuses?: { max_characters?: number } } }>(
			await request('/api/v2/instance')
		);
		charLimit = instance.configuration?.statuses?.max_characters ?? MASTODON_DEFAULT_LIMIT;
	} catch (error) {
		console.error('[social] Mastodon instance info unavailable, using default limit:', error);
		return MASTODON_DEFAULT_LIMIT;
	}
	return charLimit;
}

export const mastodon: Adapter = {
	name: 'mastodon',

	get secrets() {
		return [mastodonConfig.token ?? ''];
	},

	async text(item: SocialItem) {
		return mastodonText(item, item.url, await maxCharacters());
	},

	async publish(item) {
		const status = await json<{ id: string; url: string | null }>(
			await request('/api/v1/statuses', {
				method: 'POST',
				headers: {
					// Mastodon drops repeated requests with the same key for ~1 h: a safety net
					// on top of the database claim if a response gets lost. Scoped by site,
					// so a dev test post can't swallow the real one.
					'Idempotency-Key': `${socialConfig.site}:${item.id}`
				},
				body: JSON.stringify({
					status: mastodonText(item, item.url, await maxCharacters()),
					visibility: mastodonConfig.visibility,
					language: 'de'
				})
			})
		);
		return { externalId: status.id, externalUrl: status.url ?? undefined };
	},

	async preflight() {
		const account = await json<{ acct: string; bot: boolean }>(
			await request('/api/v1/accounts/verify_credentials')
		);
		return {
			account: account.acct,
			bot: account.bot,
			maxCharacters: await maxCharacters(),
			visibility: mastodonConfig.visibility
		};
	}
};

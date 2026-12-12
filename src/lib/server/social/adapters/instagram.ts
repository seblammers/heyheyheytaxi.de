import { absoluteUrl } from '#lib/server/feed-utils.ts';
import { instagramConfig } from '../config.ts';
import { httpError } from '../rules.ts';
import { instagramCaption } from '../text.ts';
import { PermanentError, RetryableError, type Adapter, type SocialStory } from '../types.ts';

const TIMEOUT_MS = 30_000;
const CONTAINER_POLL_MS = 2_000;
const CONTAINER_MAX_POLLS = 15;

// Graph API error codes that mean "try again later" (rate limits, temporary issues)
// https://developers.facebook.com/docs/graph-api/guides/error-handling
const TEMPORARY_CODES = new Set([1, 2, 4, 9, 17, 32, 341, 613]);
// 190 = access token invalid or expired: needs a new token, so no retry
const TOKEN_ERROR_CODE = 190;

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number } };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Portrait JPEG made for the Instagram API (src/routes/ig/lesen/[slug].jpg) */
function imageUrl(story: SocialStory): string {
	return absoluteUrl(`/ig/lesen/${encodeURIComponent(story.slug)}.jpg`);
}

async function graph<T>(
	method: 'GET' | 'POST',
	path: string,
	params: Record<string, string> = {}
): Promise<T> {
	const query = new URLSearchParams(params);
	const url = `${instagramConfig.graphUrl}${path}`;
	const response = await fetch(method === 'GET' ? `${url}?${query}` : url, {
		method,
		// Token in the header, not the URL, so it can't end up in logs
		headers: { Authorization: `Bearer ${instagramConfig.accessToken}` },
		body: method === 'POST' ? query : undefined,
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (response.ok) return response.json() as Promise<T>;

	const body = (await response.json().catch(() => ({}))) as GraphError;
	const code = body.error?.code;
	const message = `instagram HTTP ${response.status}, code ${code ?? '?'}: ${body.error?.message ?? ''}`;
	if (code === TOKEN_ERROR_CODE) throw new PermanentError(`${message} (token invalid or expired)`);
	if (code !== undefined && TEMPORARY_CODES.has(code)) throw new RetryableError(message);
	throw httpError('instagram', response.status, message, response.headers.get('retry-after'));
}

async function createContainer(story: SocialStory): Promise<string> {
	const { id } = await graph<{ id: string }>('POST', `/${instagramConfig.userId}/media`, {
		image_url: imageUrl(story),
		caption: instagramCaption(story)
	});
	return id;
}

/** Meta fetches and processes the image asynchronously; images are usually done within seconds */
async function waitUntilFinished(containerId: string): Promise<void> {
	for (let poll = 0; poll < CONTAINER_MAX_POLLS; poll++) {
		const { status_code } = await graph<{ status_code: string }>('GET', `/${containerId}`, {
			fields: 'status_code'
		});
		if (status_code === 'FINISHED') return;
		if (status_code === 'ERROR' || status_code === 'EXPIRED') {
			throw new PermanentError(`instagram container ${containerId} status ${status_code}`);
		}
		await sleep(CONTAINER_POLL_MS);
	}
	throw new RetryableError(`instagram container ${containerId} not finished in time`);
}

export const instagram: Adapter = {
	name: 'instagram',

	get secrets() {
		return [instagramConfig.accessToken ?? ''];
	},

	async text(story) {
		return instagramCaption(story);
	},

	async publish(story) {
		const containerId = await createContainer(story);
		await waitUntilFinished(containerId);
		const { id } = await graph<{ id: string }>('POST', `/${instagramConfig.userId}/media_publish`, {
			creation_id: containerId
		});

		// The post is live at this point; a missing permalink must not mark it as failed
		let permalink: string | undefined;
		try {
			({ permalink } = await graph<{ permalink?: string }>('GET', `/${id}`, {
				fields: 'permalink'
			}));
		} catch (error) {
			console.error('[social] Instagram permalink lookup failed:', error);
		}
		return { externalId: id, externalUrl: permalink };
	},

	async preflight(story, { igContainer }) {
		const account = await graph<{ username?: string }>('GET', `/${instagramConfig.userId}`, {
			fields: 'username'
		});
		const limit = await graph<{ data?: unknown[] }>(
			'GET',
			`/${instagramConfig.userId}/content_publishing_limit`,
			{ fields: 'quota_usage,config' }
		);
		const result: Record<string, unknown> = {
			username: account.username,
			publishingLimit: limit.data?.[0]
		};

		if (story) {
			const url = imageUrl(story);
			const image = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(TIMEOUT_MS) });
			result.image = { url, status: image.status, type: image.headers.get('content-type') };

			// Proves token, image URL and caption end to end without publishing;
			// unpublished containers expire after 24 h
			if (igContainer) {
				const containerId = await createContainer(story);
				await waitUntilFinished(containerId);
				result.container = { id: containerId, status: 'FINISHED (not published)' };
			}
		}
		return result;
	}
};

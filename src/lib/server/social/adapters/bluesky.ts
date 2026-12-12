import { AtpAgent, AtUri, RichText, XRPCError } from '@atproto/api';
import { storyImageCta } from '#lib/seo.ts';
import { renderOgImage } from '#lib/server/og.ts';
import { blueskyConfig } from '../config.ts';
import { httpError } from '../rules.ts';
import { blueskyText } from '../text.ts';
import { PermanentError, type Adapter, type SocialStory } from '../types.ts';

// Kept for the lifetime of the container: logging in on every run would run into
// Bluesky's createSession limits (30 per 5 min, 300 per day). The agent refreshes
// its access token on its own; if that fails, the next call logs in again.
let agent: AtpAgent | undefined;

async function loggedInAgent(): Promise<AtpAgent> {
	if (agent?.hasSession) return agent;

	const fresh = new AtpAgent({ service: blueskyConfig.service });
	try {
		await fresh.login({
			identifier: blueskyConfig.identifier ?? '',
			password: blueskyConfig.password ?? ''
		});
	} catch (error) {
		// 401 = wrong handle or app password: retrying won't fix it
		if (error instanceof XRPCError && error.status === 401) {
			throw new PermanentError(`bluesky login failed: ${error.message}`);
		}
		throw toPlatformError(error);
	}
	console.log('[social] Bluesky login as', blueskyConfig.identifier);
	agent = fresh;
	return agent;
}

function toPlatformError(error: unknown): unknown {
	if (!(error instanceof XRPCError)) return error;
	const retryAfter = error.headers?.['retry-after'] ?? null;
	return httpError('bluesky', error.status, `${error.error}: ${error.message}`, retryAfter);
}

/** Runs a call, and on an expired/invalid session logs in once more and retries it */
async function withSession<T>(call: (agent: AtpAgent) => Promise<T>): Promise<T> {
	try {
		return await call(await loggedInAgent());
	} catch (error) {
		if (!(error instanceof XRPCError && error.status === 401)) throw toPlatformError(error);
		agent = undefined;
		try {
			return await call(await loggedInAgent());
		} catch (retryError) {
			throw toPlatformError(retryError);
		}
	}
}

/** Link card with the story's OG image; posting without thumb beats not posting */
async function linkCard(agent: AtpAgent, story: SocialStory) {
	const external: { uri: string; title: string; description: string; thumb?: unknown } = {
		uri: story.url,
		title: story.title,
		description: story.preview
	};
	try {
		// Rendered in-process instead of fetching the public image URL: no round trip
		// through the proxy, and it works before DNS points at this container
		const image = await renderOgImage(story.title, story.preview, storyImageCta);
		const bytes = new Uint8Array(await image.arrayBuffer());
		const { data } = await agent.uploadBlob(bytes, { encoding: 'image/png' });
		external.thumb = data.blob;
	} catch (error) {
		console.error('[social] Bluesky thumbnail failed, posting card without it:', error);
	}
	return { $type: 'app.bsky.embed.external', external };
}

export const bluesky: Adapter = {
	name: 'bluesky',

	get secrets() {
		return [blueskyConfig.password ?? ''];
	},

	async text(story) {
		return blueskyText(story);
	},

	async publish(story) {
		const { uri } = await withSession(async (agent) => {
			const richText = new RichText({ text: blueskyText(story) });
			// Turns the hashtags into real, clickable tags
			await richText.detectFacets(agent);
			return agent.post({
				text: richText.text,
				facets: richText.facets,
				embed: await linkCard(agent, story),
				langs: ['de'],
				createdAt: new Date().toISOString()
			});
		});
		const { rkey } = new AtUri(uri);
		return {
			externalId: uri,
			externalUrl: `https://bsky.app/profile/${blueskyConfig.identifier}/post/${rkey}`
		};
	},

	async preflight() {
		const agent = await withSession(async (agent) => agent);
		return { handle: agent.session?.handle, did: agent.did, service: blueskyConfig.service };
	}
};

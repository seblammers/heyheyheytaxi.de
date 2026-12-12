import {
	SOCIAL_MODE,
	SOCIAL_PLATFORMS,
	SOCIAL_CRON_SECRET,
	SOCIAL_DELAY_MINUTES,
	SOCIAL_MAX_PER_RUN,
	SOCIAL_MAX_ATTEMPTS,
	SUPABASE_SERVICE_ROLE_KEY,
	MASTODON_URL,
	MASTODON_TOKEN,
	MASTODON_VISIBILITY,
	BLUESKY_SERVICE,
	BLUESKY_IDENTIFIER,
	BLUESKY_APP_PASSWORD,
	INSTAGRAM_GRAPH_URL,
	INSTAGRAM_USER_ID,
	INSTAGRAM_ACCESS_TOKEN
} from '$app/env/private';
import { site } from '#lib/site.ts';
import type { SocialPlatform } from './types.ts';

// Values are parsed and validated in src/env.ts; this file only decides what is usable

export const socialConfig = {
	mode: SOCIAL_MODE,
	cronSecret: SOCIAL_CRON_SECRET,
	serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY,
	delayMinutes: SOCIAL_DELAY_MINUTES,
	maxPerRun: SOCIAL_MAX_PER_RUN,
	maxAttempts: SOCIAL_MAX_ATTEMPTS,
	/** Rows are scoped by host, because dev and prod share one database */
	get site(): string {
		return new URL(site.url).host;
	}
};

export const mastodonConfig = {
	url: MASTODON_URL,
	token: MASTODON_TOKEN,
	visibility: MASTODON_VISIBILITY
};

export const blueskyConfig = {
	service: BLUESKY_SERVICE ?? 'https://bsky.social',
	identifier: BLUESKY_IDENTIFIER,
	password: BLUESKY_APP_PASSWORD
};

export const instagramConfig = {
	graphUrl: INSTAGRAM_GRAPH_URL,
	userId: INSTAGRAM_USER_ID,
	accessToken: INSTAGRAM_ACCESS_TOKEN
};

/** Env vars each platform needs; a listed platform missing one of them is disabled */
const required: Record<SocialPlatform, Record<string, string | undefined>> = {
	mastodon: { MASTODON_URL, MASTODON_TOKEN },
	bluesky: { BLUESKY_IDENTIFIER, BLUESKY_APP_PASSWORD },
	instagram: { INSTAGRAM_GRAPH_URL, INSTAGRAM_USER_ID, INSTAGRAM_ACCESS_TOKEN }
};

/** Platforms listed in SOCIAL_PLATFORMS whose credentials are complete */
export function enabledPlatforms(): { enabled: SocialPlatform[]; misconfigured: string[] } {
	const enabled: SocialPlatform[] = [];
	const misconfigured: string[] = [];
	for (const platform of SOCIAL_PLATFORMS) {
		const missing = Object.entries(required[platform])
			.filter(([, value]) => !value)
			.map(([name]) => name);
		if (missing.length) misconfigured.push(`${platform}: missing ${missing.join(', ')}`);
		else enabled.push(platform);
	}
	return { enabled, misconfigured };
}

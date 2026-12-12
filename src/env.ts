import { defineEnvVars } from '@sveltejs/kit/env';

// All variables are declared optional on purpose: SvelteKit validates them during
// the build too, and the Docker build runs without any env vars. Required values
// are checked where they are used (e.g. src/lib/server/supabase.ts).
const optional = (input: string | undefined) => input;

// Normalized here so every consumer can append paths without double slashes
const siteUrl = (input: string | undefined) => input?.replace(/\/+$/, '') || undefined;

const rssItemLimit = (input: string | undefined) => {
	if (!input) return 50;
	const limit = Number(input);
	if (!Number.isInteger(limit) || limit < 1) {
		throw new Error('PUBLIC_RSS_ITEM_LIMIT must be a positive integer');
	}
	return limit;
};

// Social posting (see plans/social-posting-implementation.md). Parsed here so the
// social module gets typed values and a typo fails loudly at startup.
const socialModes = ['off', 'dry', 'live'] as const;
const socialPlatforms = ['mastodon', 'bluesky', 'instagram'] as const;
const mastodonVisibilities = ['public', 'unlisted', 'private', 'direct'] as const;

function oneOf<const T extends readonly string[]>(name: string, values: T, fallback: T[number]) {
	return (input: string | undefined): T[number] => {
		if (!input) return fallback;
		if (!values.includes(input)) throw new Error(`${name} must be one of: ${values.join(', ')}`);
		return input;
	};
}

function positiveInt(name: string, fallback: number, { allowZero = false } = {}) {
	return (input: string | undefined) => {
		if (!input) return fallback;
		const value = Number(input);
		if (!Number.isInteger(value) || value < (allowZero ? 0 : 1)) {
			throw new Error(`${name} must be a ${allowZero ? 'non-negative' : 'positive'} integer`);
		}
		return value;
	};
}

const platformList = (input: string | undefined) => {
	const names = (input ?? '')
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean);
	const unknown = names.filter((name) => !(socialPlatforms as readonly string[]).includes(name));
	if (unknown.length) {
		throw new Error(`SOCIAL_PLATFORMS has unknown entries: ${unknown.join(', ')}`);
	}
	return names as (typeof socialPlatforms)[number][];
};

export const variables = defineEnvVars({
	RESEND_WEBHOOK_SECRET: { schema: optional },
	NOTIFY_TO_EMAIL: { schema: optional },
	NOTIFY_FROM_EMAIL: { schema: optional },
	RESEND_API_KEY: { schema: optional },
	PUBLIC_SUPABASE_URL: { public: true, schema: optional },
	PUBLIC_SUPABASE_ANON_KEY: { public: true, schema: optional },
	PUBLIC_SITE_URL: {
		public: true,
		schema: siteUrl,
		description: 'Absolute site URL without trailing slash, e.g. https://heyheyheytaxi.de'
	},
	PUBLIC_SITE_TITLE: { public: true, schema: optional },
	PUBLIC_SITE_DESCRIPTION: { public: true, schema: optional },
	PUBLIC_RSS_ITEM_LIMIT: {
		public: true,
		schema: rssItemLimit,
		description: 'Maximum number of stories in /rss.xml (default 50)'
	},
	SOCIAL_MODE: {
		schema: oneOf('SOCIAL_MODE', socialModes, 'off'),
		description: 'off | dry | live (default off). Only prod runs live'
	},
	SOCIAL_PLATFORMS: {
		schema: platformList,
		description: 'Comma-separated: mastodon, bluesky, instagram'
	},
	SOCIAL_CRON_SECRET: {
		schema: optional,
		description: 'Bearer token for /api/cron/social'
	},
	SOCIAL_DELAY_MINUTES: {
		schema: positiveInt('SOCIAL_DELAY_MINUTES', 30, { allowZero: true }),
		description: 'Minutes between first seeing an approved story and posting it (default 30)'
	},
	SOCIAL_MAX_PER_RUN: {
		schema: positiveInt('SOCIAL_MAX_PER_RUN', 1),
		description: 'Posts per platform per run (default 1)'
	},
	SOCIAL_MAX_ATTEMPTS: {
		schema: positiveInt('SOCIAL_MAX_ATTEMPTS', 5),
		description: 'Attempts before a delivery is marked failed (default 5)'
	},
	SUPABASE_SERVICE_ROLE_KEY: {
		schema: optional,
		description: 'Service-role key; only used by the social module (RLS-protected table)'
	},
	MASTODON_URL: { schema: siteUrl, description: 'Instance URL, e.g. https://cultur.social' },
	MASTODON_TOKEN: { schema: optional },
	MASTODON_VISIBILITY: {
		schema: oneOf('MASTODON_VISIBILITY', mastodonVisibilities, 'public'),
		description: 'public in prod, direct for testing (only the account itself sees it)'
	},
	BLUESKY_SERVICE: { schema: siteUrl, description: 'Default https://bsky.social' },
	BLUESKY_IDENTIFIER: { schema: optional, description: 'Handle, e.g. heyheyheytaxi.de' },
	BLUESKY_APP_PASSWORD: { schema: optional },
	INSTAGRAM_GRAPH_URL: {
		schema: siteUrl,
		description: 'Graph API base incl. version, e.g. https://graph.facebook.com/v23.0'
	},
	INSTAGRAM_USER_ID: { schema: optional },
	INSTAGRAM_ACCESS_TOKEN: { schema: optional },
	// Admin section (see plans/admin-plan.md). Without both, /admin doesn't exist (404).
	ADMIN_USERNAME: { schema: optional, description: 'HTTP Basic Auth user for /admin' },
	ADMIN_PASSWORD: { schema: optional, description: 'HTTP Basic Auth password for /admin' }
});

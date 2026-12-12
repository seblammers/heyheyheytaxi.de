import type { SocialPlatform } from '#lib/server/db/schema.ts';

export type { SocialPlatform };

/** An approved story, prepared for posting */
export interface SocialStory {
	/** posts.id */
	id: string;
	slug: string;
	title: string;
	/** CC BY-SA attribution; empty names are posted as "anonym" */
	authorName: string | null;
	/** storyPreview(content): identical to the text on the OG/IG images */
	preview: string;
	/** Absolute story URL */
	url: string;
}

export type PublishResult = { externalId: string; externalUrl?: string };

/** Adapter decided not to post this story; the delivery becomes `skipped` */
export class SkipDelivery extends Error {
	override name = 'SkipDelivery';
}

/** Retrying won't help (bad credentials, validation); the delivery fails immediately */
export class PermanentError extends Error {
	override name = 'PermanentError';
}

/** Temporary problem; retried with backoff, or after `retryAfterMs` if the platform said so */
export class RetryableError extends Error {
	override name = 'RetryableError';

	constructor(
		message: string,
		readonly retryAfterMs?: number
	) {
		super(message);
	}
}

export interface PreflightOptions {
	/** Instagram only: create (but never publish) a media container */
	igContainer?: boolean;
}

export interface Adapter {
	name: SocialPlatform;
	/** The exact post text, also shown in dry runs */
	text(story: SocialStory): Promise<string>;
	publish(story: SocialStory): Promise<PublishResult>;
	/** Read-only checks for dry runs: credentials, limits, image reachability */
	preflight(story: SocialStory | undefined, options: PreflightOptions): Promise<unknown>;
	/** Values that must never end up in logs or the database */
	secrets: string[];
}

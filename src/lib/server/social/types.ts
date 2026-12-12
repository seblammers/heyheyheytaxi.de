import type { SocialPlatform, SocialSource } from '#lib/server/db/schema.ts';
import type { TextItem } from '#lib/utils/social-text.ts';

export type { SocialPlatform, SocialSource };

/** A story or announcement, prepared for posting */
export interface SocialItem extends TextItem {
	/** posts.id or announcements.id */
	id: string;
	/** Story slug, or a readable label for announcements; stored in social_deliveries.slug */
	slug: string;
	/** Absolute link target: the story page, or the announcement's link (default homepage) */
	url: string;
	/** Absolute, public JPEG for Instagram (Meta fetches it) */
	instagramImageUrl: string;
	/** Button label on the link card image; stories only */
	imageCta?: string;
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
	text(item: SocialItem): Promise<string>;
	publish(item: SocialItem): Promise<PublishResult>;
	/** Read-only checks for dry runs: credentials, limits, image reachability */
	preflight(item: SocialItem | undefined, options: PreflightOptions): Promise<unknown>;
	/** Values that must never end up in logs or the database */
	secrets: string[];
}

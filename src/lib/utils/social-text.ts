// Post texts for all platforms. Pure and not in lib/server: the admin's announcement
// form uses it in the browser for the live preview, and Vitest runs it without SvelteKit.
// Every platform posts the same text; only the link line differs (see plans).

export const HASHTAGS = '#taxigeschichten #heyheyheytaxi #kindergeschichten #vorlesen';
export const ANONYMOUS = 'anonym';

export const BLUESKY_LIMIT = 300;
export const INSTAGRAM_LIMIT = 2200;
export const MASTODON_DEFAULT_LIMIT = 500;
/** Mastodon counts every URL as this many characters, regardless of its length */
export const MASTODON_URL_LENGTH = 23;

/** Below this, the title is shortened instead, so the preview keeps some substance */
const MIN_PREVIEW_GRAPHEMES = 60;

export type SocialKind = 'story' | 'announcement';

/** Links aren't clickable in Instagram captions, hence a "Link in Bio" hint */
export const INSTAGRAM_LINK_LINES: Record<SocialKind, string> = {
	story: 'Die ganze Geschichte: Link in der Bio',
	announcement: 'Mehr dazu: Link in der Bio'
};

const segmenter = new Intl.Segmenter('de', { granularity: 'grapheme' });

function graphemes(text: string): string[] {
	return Array.from(segmenter.segment(text), ({ segment }) => segment);
}

/** User-perceived characters; Bluesky's limit is counted this way */
export function graphemeLength(text: string): number {
	return graphemes(text).length;
}

/** Code points; never less than graphemes, and what Postgres' char_length counts */
export function codePointLength(text: string): number {
	return [...text].length;
}

/**
 * Shortens to at most `max` graphemes, at a word boundary if possible, ending in "…".
 * Works on graphemes so emoji and combined characters are never split.
 */
export function truncateGraphemes(text: string, max: number): string {
	const parts = graphemes(text);
	if (parts.length <= max) return text;
	if (max <= 1) return '…';

	const cut = parts.slice(0, max - 1).join('');
	// If the cut already ends at a word boundary, keep the last word
	const endsAtWord = /\s/.test(parts[max - 1]);
	const lastSpace = cut.lastIndexOf(' ');
	const base = endsAtWord || lastSpace <= 0 ? cut : cut.slice(0, lastSpace);
	// Drop dangling punctuation so it doesn't read "Wort,…"
	return `${base.replace(/[\s.,;:!?…–-]+$/u, '')}…`;
}

/** Mastodon's count: code points, with every URL counted as 23 */
export function mastodonLength(text: string): number {
	const placeholder = 'x'.repeat(MASTODON_URL_LENGTH);
	return codePointLength(text.replace(/https?:\/\/\S+/g, placeholder));
}

export interface TextItem {
	kind: SocialKind;
	title: string;
	/** Line below the title; null for none (announcements) */
	byline: string | null;
	preview: string;
}

/** The second line of story posts: the author, as CC BY-SA attribution */
export function storyByline(authorName: string | null): string {
	return `Eine Taxi-Geschichte von ${authorName?.trim() || ANONYMOUS}`;
}

/** The shared text, with an optional platform line (link) before the hashtags */
function compose(title: string, byline: string | null, preview: string, linkLine?: string) {
	const header = byline ? `${title}\n${byline}` : title;
	return [header, preview, linkLine, HASHTAGS].filter(Boolean).join('\n\n');
}

/**
 * Builds the shared text and only shortens it if it exceeds `limit`: first the
 * preview (down to a minimum), then the title. Byline, link line and hashtags are
 * never cut. Announcements are validated to always fit, so they're never shortened.
 */
export function socialText(
	item: TextItem,
	{
		limit,
		linkLine,
		measure = graphemeLength
	}: { limit: number; linkLine?: string; measure?: (text: string) => number }
): string {
	let { title, preview } = item;

	// Each round removes at least one grapheme, so this ends; the cap is a safety net
	for (let round = 0; round < 100; round++) {
		const text = compose(title, item.byline, preview, linkLine);
		const overflow = measure(text) - limit;
		if (overflow <= 0) return text;

		const previewLength = graphemeLength(preview);
		if (previewLength > MIN_PREVIEW_GRAPHEMES) {
			const target = Math.max(MIN_PREVIEW_GRAPHEMES, previewLength - overflow);
			preview = truncateGraphemes(item.preview, target);
		} else {
			const titleLength = graphemeLength(title);
			if (titleLength <= 1) break;
			title = truncateGraphemes(item.title, Math.max(1, titleLength - overflow));
		}
	}

	throw new Error(`Post text does not fit into ${limit} characters`);
}

/** Each platform's limit and how it counts, e.g. for the admin preview */
export const platformLimits = {
	mastodon: { limit: MASTODON_DEFAULT_LIMIT, measure: mastodonLength },
	bluesky: { limit: BLUESKY_LIMIT, measure: graphemeLength },
	instagram: { limit: INSTAGRAM_LIMIT, measure: codePointLength }
} as const;

export function mastodonText(item: TextItem, url: string, limit = MASTODON_DEFAULT_LIMIT) {
	return socialText(item, { limit, linkLine: url, measure: mastodonLength });
}

/** No URL in the text: the link card carries it */
export function blueskyText(item: TextItem) {
	return socialText(item, { limit: BLUESKY_LIMIT });
}

export function instagramCaption(item: TextItem) {
	return socialText(item, {
		limit: INSTAGRAM_LIMIT,
		linkLine: INSTAGRAM_LINK_LINES[item.kind],
		measure: platformLimits.instagram.measure
	});
}

// --- Announcement limits (plans/admin-plan.md §5) ---

/**
 * Bluesky is the tightest: title + "\n\n" + body + "\n\n" + hashtags ≤ 300, so
 * title + body ≤ 236. Body ≤ 200 matches the space the image has for the text.
 * Counted in code points, like the database constraint (add_announcements.sql).
 */
export const ANNOUNCEMENT_MAX_TOTAL = BLUESKY_LIMIT - HASHTAGS.length - 4;
export const ANNOUNCEMENT_MAX_BODY = 200;

/** German error message, or null if the announcement fits everywhere unshortened */
export function announcementLengthError(title: string, body: string): string | null {
	const total = codePointLength(title) + codePointLength(body);
	if (codePointLength(body) > ANNOUNCEMENT_MAX_BODY) {
		return `Der Text darf höchstens ${ANNOUNCEMENT_MAX_BODY} Zeichen haben.`;
	}
	if (total > ANNOUNCEMENT_MAX_TOTAL) {
		return `Titel und Text dürfen zusammen höchstens ${ANNOUNCEMENT_MAX_TOTAL} Zeichen haben (jetzt ${total}).`;
	}
	return null;
}

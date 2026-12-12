// Post texts for all platforms. Pure (no $app imports), so it can be unit-tested.
// Every platform posts the same text; only the link line differs (see plan §6).

export const HASHTAGS = '#taxigeschichten #heyheyheytaxi #kindergeschichten #vorlesen';
export const ANONYMOUS = 'anonym';
export const INSTAGRAM_LINK_LINE = 'Die ganze Geschichte: Link in der Bio';

export const BLUESKY_LIMIT = 300;
export const INSTAGRAM_LIMIT = 2200;
export const MASTODON_DEFAULT_LIMIT = 500;
/** Mastodon counts every URL as this many characters, regardless of its length */
export const MASTODON_URL_LENGTH = 23;

/** Below this, the title is shortened instead, so the preview keeps some substance */
const MIN_PREVIEW_GRAPHEMES = 60;

const segmenter = new Intl.Segmenter('de', { granularity: 'grapheme' });

function graphemes(text: string): string[] {
	return Array.from(segmenter.segment(text), ({ segment }) => segment);
}

/** User-perceived characters; Bluesky's limit is counted this way */
export function graphemeLength(text: string): number {
	return graphemes(text).length;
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
	return [...text.replace(/https?:\/\/\S+/g, placeholder)].length;
}

export interface TextStory {
	title: string;
	authorName: string | null;
	preview: string;
}

/** The shared text, with an optional platform line (link) before the hashtags */
function compose(title: string, authorName: string | null, preview: string, linkLine?: string) {
	const author = authorName?.trim() || ANONYMOUS;
	return [`${title}\nEine Taxi-Geschichte von ${author}`, preview, linkLine, HASHTAGS]
		.filter(Boolean)
		.join('\n\n');
}

/**
 * Builds the shared text and only shortens it if it exceeds `limit`: first the
 * preview (down to a minimum), then the title. Author line, link line and
 * hashtags are never cut.
 */
export function socialText(
	story: TextStory,
	{
		limit,
		linkLine,
		measure = graphemeLength
	}: { limit: number; linkLine?: string; measure?: (text: string) => number }
): string {
	let { title, preview } = story;

	// Each round removes at least one grapheme, so this ends; the cap is a safety net
	for (let round = 0; round < 100; round++) {
		const text = compose(title, story.authorName, preview, linkLine);
		const overflow = measure(text) - limit;
		if (overflow <= 0) return text;

		const previewLength = graphemeLength(preview);
		if (previewLength > MIN_PREVIEW_GRAPHEMES) {
			const target = Math.max(MIN_PREVIEW_GRAPHEMES, previewLength - overflow);
			preview = truncateGraphemes(story.preview, target);
		} else {
			const titleLength = graphemeLength(title);
			if (titleLength <= 1) break;
			title = truncateGraphemes(story.title, Math.max(1, titleLength - overflow));
		}
	}

	throw new Error(`Post text does not fit into ${limit} characters`);
}

/** Each platform's limit and how it counts, e.g. for the admin preview */
export const platformLimits = {
	mastodon: { limit: MASTODON_DEFAULT_LIMIT, measure: mastodonLength },
	bluesky: { limit: BLUESKY_LIMIT, measure: graphemeLength },
	instagram: { limit: INSTAGRAM_LIMIT, measure: (text: string) => [...text].length }
} as const;

export function mastodonText(story: TextStory, url: string, limit = MASTODON_DEFAULT_LIMIT) {
	return socialText(story, { limit, linkLine: url, measure: mastodonLength });
}

/** No URL in the text: the link card carries it */
export function blueskyText(story: TextStory) {
	return socialText(story, { limit: BLUESKY_LIMIT });
}

/** Links aren't clickable in captions, hence the "Link in Bio" hint */
export function instagramCaption(story: TextStory) {
	return socialText(story, {
		limit: INSTAGRAM_LIMIT,
		linkLine: INSTAGRAM_LINK_LINE,
		measure: platformLimits.instagram.measure
	});
}

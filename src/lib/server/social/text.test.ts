import { describe, expect, it } from 'vitest';
import {
	ANONYMOUS,
	BLUESKY_LIMIT,
	HASHTAGS,
	INSTAGRAM_LINK_LINE,
	blueskyText,
	graphemeLength,
	instagramCaption,
	mastodonLength,
	mastodonText,
	truncateGraphemes,
	type TextStory
} from './text.ts';

const url = 'https://heyheyheytaxi.de/lesen/ein-sehr-langer-slug-fuer-eine-geschichte-mxkf885x';

const short: TextStory = {
	title: 'Zahnpastataxi',
	authorName: 'Mia',
	preview: 'Das Taxi fährt los.'
};

// Worst case allowed by the submit form: 200-char title, 100-char name, full preview
const long: TextStory = {
	title: 'Ein sehr langer Titel '.repeat(10).slice(0, 200),
	authorName: 'N'.repeat(100),
	preview: `${'Wörter mit Umlauten und 🚕 Emoji '.repeat(7).slice(0, 199)}…`
};

describe('truncateGraphemes', () => {
	it('keeps short text unchanged', () => {
		expect(truncateGraphemes('Hallo Welt', 20)).toBe('Hallo Welt');
	});

	it('cuts at a word boundary and adds an ellipsis', () => {
		expect(truncateGraphemes('Hallo schöne Welt', 14)).toBe('Hallo schöne…');
	});

	it('never splits an emoji', () => {
		const family = '👨‍👩‍👧';
		const result = truncateGraphemes(`${family}${family}${family}`, 2);
		expect(result).toBe(`${family}…`);
	});

	it('drops dangling punctuation before the ellipsis', () => {
		expect(truncateGraphemes('Erst das, dann jenes', 10)).toBe('Erst das…');
	});
});

describe('mastodonLength', () => {
	it('counts URLs as 23 characters', () => {
		expect(mastodonLength(`a ${url}`)).toBe(2 + 23);
	});
});

describe('shared text', () => {
	it('is identical on all platforms apart from the link line', () => {
		const mastodon = mastodonText(short, url);
		const bluesky = blueskyText(short);
		const instagram = instagramCaption(short);

		expect(bluesky).toBe(
			`Zahnpastataxi\nEine Taxi-Geschichte von Mia\n\nDas Taxi fährt los.\n\n${HASHTAGS}`
		);
		expect(mastodon).toBe(bluesky.replace(`\n\n${HASHTAGS}`, `\n\n${url}\n\n${HASHTAGS}`));
		expect(instagram).toBe(
			bluesky.replace(`\n\n${HASHTAGS}`, `\n\n${INSTAGRAM_LINK_LINE}\n\n${HASHTAGS}`)
		);
	});

	it('posts empty names as "anonym"', () => {
		expect(blueskyText({ ...short, authorName: '  ' })).toContain(
			`Eine Taxi-Geschichte von ${ANONYMOUS}`
		);
		expect(blueskyText({ ...short, authorName: null })).toContain(ANONYMOUS);
	});

	it('stays within every limit in the worst case', () => {
		expect(graphemeLength(blueskyText(long))).toBeLessThanOrEqual(BLUESKY_LIMIT);
		expect(mastodonLength(mastodonText(long, url))).toBeLessThanOrEqual(500);
		expect([...instagramCaption(long)].length).toBeLessThanOrEqual(2200);
	});

	it('never cuts author line, link and hashtags', () => {
		for (const text of [blueskyText(long), mastodonText(long, url), instagramCaption(long)]) {
			expect(text).toContain(`Eine Taxi-Geschichte von ${long.authorName}`);
			expect(text.endsWith(HASHTAGS)).toBe(true);
		}
		expect(mastodonText(long, url)).toContain(url);
	});

	it('shortens the preview before the title', () => {
		// Fits once the preview is shortened, so the title must stay complete
		const story = { ...long, title: 'Ein Titel von normaler Länge', authorName: 'Mia' };
		const text = blueskyText(story);
		expect(text.startsWith(`${story.title}\n`)).toBe(true);
		expect(text).not.toContain(story.preview);
		expect(graphemeLength(text)).toBeLessThanOrEqual(BLUESKY_LIMIT);
	});

	it('keeps the full preview on Instagram and Mastodon for typical stories', () => {
		const story = { ...short, preview: long.preview };
		expect(instagramCaption(story)).toContain(long.preview);
		expect(mastodonText(story, url)).toContain(long.preview);
	});
});

import { describe, expect, it } from 'vitest';
import {
	ANNOUNCEMENT_MAX_TOTAL,
	ANONYMOUS,
	BLUESKY_LIMIT,
	HASHTAGS,
	INSTAGRAM_LINK_LINES,
	announcementLengthError,
	blueskyText,
	graphemeLength,
	instagramCaption,
	mastodonLength,
	mastodonText,
	storyByline,
	truncateGraphemes,
	type TextItem
} from './social-text.ts';

const url = 'https://heyheyheytaxi.de/lesen/ein-sehr-langer-slug-fuer-eine-geschichte-mxkf885x';

// Test helper: a story item as source.ts builds it
const story = (title: string, authorName: string | null, preview: string): TextItem => ({
	kind: 'story',
	title,
	byline: storyByline(authorName),
	preview
});

const short = story('Zahnpastataxi', 'Mia', 'Das Taxi fährt los.');

// Worst case allowed by the submit form: 200-char title, 100-char name, full preview
const longAuthor = 'N'.repeat(100);
const long = story(
	'Ein sehr langer Titel '.repeat(10).slice(0, 200),
	longAuthor,
	`${'Wörter mit Umlauten und 🚕 Emoji '.repeat(7).slice(0, 199)}…`
);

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
			bluesky.replace(`\n\n${HASHTAGS}`, `\n\n${INSTAGRAM_LINK_LINES.story}\n\n${HASHTAGS}`)
		);
	});

	it('posts empty names as "anonym"', () => {
		expect(blueskyText(story('Titel', '  ', 'Text'))).toContain(
			`Eine Taxi-Geschichte von ${ANONYMOUS}`
		);
		expect(blueskyText(story('Titel', null, 'Text'))).toContain(ANONYMOUS);
	});

	it('stays within every limit in the worst case', () => {
		expect(graphemeLength(blueskyText(long))).toBeLessThanOrEqual(BLUESKY_LIMIT);
		expect(mastodonLength(mastodonText(long, url))).toBeLessThanOrEqual(500);
		expect([...instagramCaption(long)].length).toBeLessThanOrEqual(2200);
	});

	it('never cuts author line, link and hashtags', () => {
		for (const text of [blueskyText(long), mastodonText(long, url), instagramCaption(long)]) {
			expect(text).toContain(`Eine Taxi-Geschichte von ${longAuthor}`);
			expect(text.endsWith(HASHTAGS)).toBe(true);
		}
		expect(mastodonText(long, url)).toContain(url);
	});

	it('shortens the preview before the title', () => {
		// Fits once the preview is shortened, so the title must stay complete
		const item = story('Ein Titel von normaler Länge', 'Mia', long.preview);
		const text = blueskyText(item);
		expect(text.startsWith(`${item.title}\n`)).toBe(true);
		expect(text).not.toContain(item.preview);
		expect(graphemeLength(text)).toBeLessThanOrEqual(BLUESKY_LIMIT);
	});

	it('keeps the full preview on Instagram and Mastodon for typical stories', () => {
		const item = { ...short, preview: long.preview };
		expect(instagramCaption(item)).toContain(long.preview);
		expect(mastodonText(item, url)).toContain(long.preview);
	});
});

describe('announcements', () => {
	const announcement = (title: string, body: string): TextItem => ({
		kind: 'announcement',
		title,
		byline: null,
		preview: body
	});

	it('have no second line and their own Instagram link line', () => {
		const item = announcement('Neue Sticker!', 'Ab sofort gibt es Aufkleber.');
		expect(blueskyText(item)).toBe(`Neue Sticker!\n\nAb sofort gibt es Aufkleber.\n\n${HASHTAGS}`);
		expect(instagramCaption(item)).toContain(`\n\n${INSTAGRAM_LINK_LINES.announcement}\n\n`);
	});

	it('fit every platform unshortened at the maximum length', () => {
		const body = 'b'.repeat(200);
		const title = 't'.repeat(ANNOUNCEMENT_MAX_TOTAL - 200);
		expect(announcementLengthError(title, body)).toBeNull();
		const item = announcement(title, body);
		expect(blueskyText(item)).toContain(body);
		expect(blueskyText(item)).toContain(title);
		expect(graphemeLength(blueskyText(item))).toBe(BLUESKY_LIMIT);
		expect(mastodonText(item, url)).toContain(body);
	});

	it('are rejected when too long', () => {
		expect(announcementLengthError('t', 'b'.repeat(201))).toMatch(/höchstens 200/);
		expect(announcementLengthError('t'.repeat(40), 'b'.repeat(200))).toMatch(/zusammen/);
		// Emoji with joiners count as several code points, like in the database
		expect(announcementLengthError('t', '👨‍👩‍👧'.repeat(50))).not.toBeNull();
	});
});

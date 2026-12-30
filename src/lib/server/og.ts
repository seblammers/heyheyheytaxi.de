import { read } from '$app/server';
import { render } from 'svelte/server';
import type { ComponentProps } from 'svelte';
import { error } from '@sveltejs/kit';
import { ImageResponse } from '@ethercorps/sveltekit-og';
import { ImageResponse as TakumiImageResponse } from '@ethercorps/sveltekit-og/takumi';
import { and, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { posts } from '#lib/server/db/schema.ts';
import { storyPreview } from '#lib/server/story-preview.ts';
import { announcementLogoPose } from '#lib/server/announcement-logo.ts';
import OgImage from '#lib/components/OgImage.svelte';
import zillaSlabRegular from '@fontsource/zilla-slab/files/zilla-slab-latin-400-normal.woff';
import zillaSlabBold from '@fontsource/zilla-slab/files/zilla-slab-latin-700-normal.woff';
import zillaSlabRegularWoff2 from '@fontsource/zilla-slab/files/zilla-slab-latin-400-normal.woff2';
import zillaSlabBoldWoff2 from '@fontsource/zilla-slab/files/zilla-slab-latin-700-normal.woff2';

// Satori can't read woff2, so the woff files are used. read() loads the bundled
// asset from disk, which avoids fetching fonts from a CDN on every cold start.
// Takumi's WASM build is the opposite: it can't read woff, only woff2.
const fontFiles = {
	woff: [zillaSlabRegular, zillaSlabBold],
	woff2: [zillaSlabRegularWoff2, zillaSlabBoldWoff2]
};

type FontFormat = keyof typeof fontFiles;
type Font = { name: string; data: ArrayBuffer; weight: 400 | 700 };

const fontsPromises: Partial<Record<FontFormat, Promise<Font[]>>> = {};

function loadFonts(format: FontFormat) {
	const [regularFile, boldFile] = fontFiles[format];
	fontsPromises[format] ??= Promise.all([
		read(regularFile).arrayBuffer(),
		read(boldFile).arrayBuffer()
	])
		.then(([regular, bold]) => [
			{ name: 'Zilla Slab', data: regular, weight: 400 as const },
			{ name: 'Zilla Slab', data: bold, weight: 700 as const }
		])
		.catch((error) => {
			// Allow a retry on the next request instead of caching the failure
			delete fontsPromises[format];
			throw error;
		});
	return fontsPromises[format];
}

/**
 * OgImage as an HTML string for the image engines. Passing the component itself
 * would let the library render it, but satori-html chokes on the comment markers
 * Svelte adds around {@html} (needed for unescaped text, see OgImage.svelte).
 */
function ogImageHtml(props: ComponentProps<typeof OgImage>): string {
	// satori-html drops line breaks inside text instead of treating them as spaces,
	// so "Zeile\nZeile" would render as "ZeileZeile" (announcements are multi-line)
	const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
	const text = { ...props, title: oneLine(props.title), description: oneLine(props.description) };
	return render(OgImage, { props: text }).body.replace(/<!--[\s\S]*?-->/g, '');
}

/**
 * Renders the branded OG image. URLs carry a content hash (see Meta.svelte),
 * so the default immutable one-year cache header of ImageResponse is safe.
 */
export async function renderOgImage(title: string, description: string, cta?: string) {
	const fonts = await loadFonts('woff');
	return new ImageResponse(ogImageHtml({ title, description, cta }), { fonts });
}

/**
 * Renders the same card as a portrait JPEG for posting via the Instagram API,
 * which only accepts JPEG. Satori can't encode JPEG, hence the Takumi engine.
 * The URL has no content hash, so it gets a short cache instead of immutable.
 */
export async function renderInstagramImage(title: string, description: string, cta?: string) {
	return instagramResponse({ title, description, cta });
}

/**
 * Announcements are inverted (yellow on blue), so they stand out from the yellow
 * story posts in the Instagram grid, and get the taxi in a varying pose.
 */
export async function renderAnnouncementInstagramImage(
	announcement: { title: string; body: string },
	/** Place in creation order, from announcementSequence() */
	sequence: number
) {
	return instagramResponse({
		title: announcement.title,
		description: announcement.body,
		inverted: true,
		logo: announcementLogoPose(sequence)
	});
}

async function instagramResponse(props: ComponentProps<typeof OgImage>) {
	const fonts = await loadFonts('woff2');
	return new TakumiImageResponse(ogImageHtml(props), {
		width: 1080,
		height: 1350,
		format: 'jpeg',
		quality: 90,
		fonts,
		headers: { 'Cache-Control': 'public, max-age=3600' }
	});
}

/**
 * Title and preview text of an approved story, for the image endpoints. Pending
 * or rejected stories must not be publicly rendered (moderation hasn't cleared them).
 */
export async function findApprovedStory(slug: string) {
	let post: { title: string; content: string } | undefined;
	try {
		[post] = await db()
			.select({ title: posts.title, content: posts.content })
			.from(posts)
			.where(and(eq(posts.slug, slug), eq(posts.status, 'approved')))
			.limit(1);
	} catch (dbError) {
		console.error('[og] Error:', dbError);
		error(500, 'Bild konnte nicht erstellt werden');
	}
	if (!post) error(404, 'Geschichte nicht gefunden');

	// Same teaser as the story cards, so the image shows the story's beginning
	// Sanitized first, so the excerpt sees the same entity encoding as on the cards
	return { title: post.title, preview: storyPreview(post.content) };
}

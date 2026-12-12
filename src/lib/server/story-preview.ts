import { sanitizeStoryHtml } from '#lib/server/utils/sanitize.ts';
import { excerpt } from '#lib/utils/excerpt.ts';

/**
 * The one story teaser for everything outside the site itself: OG/IG images,
 * RSS and social posts all show exactly this text. Takes raw (unsanitized) HTML;
 * sanitizing first gives the excerpt the same entity encoding as the story cards,
 * which call excerpt() on already sanitized content with the same default length.
 */
export function storyPreview(html: string): string {
	return excerpt(sanitizeStoryHtml(html));
}

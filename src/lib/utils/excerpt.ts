/**
 * Plain-text teaser from sanitized story HTML (see sanitizeStoryHtml).
 * Shared by story cards, OG/Instagram images and the RSS feed, so every
 * teaser reads the same. Not in lib/server: PostCard also runs in the browser.
 */
export function excerpt(html: string, maxLength = 200): string {
	const text = html
		// Paragraphs and line breaks become spaces so they don't run together;
		// inline tags (strong, em, u) are dropped so words inside them stay intact
		.replace(/<\/?(p|br)\b[^>]*>/g, ' ')
		.replace(/<[^>]+>/g, '')
		// sanitize-html only encodes these three in text nodes; &amp; must go last
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/\s+/g, ' ')
		.trim();

	if (text.length <= maxLength) return text;
	const cut = text.slice(0, maxLength);
	return `${cut.slice(0, cut.lastIndexOf(' ')) || cut}…`;
}

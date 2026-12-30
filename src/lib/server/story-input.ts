import { z } from 'zod';
import { sanitizeStoryHtml, textLength } from '#lib/server/utils/sanitize.ts';

// Validation shared by the public forms (routes/lesen/data.remote.ts) and the admin edit,
// so a story an admin saves follows the same rules as one an author submits.

// Sanitize submitted HTML, then validate the visible text length. Done in the
// schema so violations show up as field issues in the form instead of an error page.
export const storyContent = z
	.string()
	.transform(sanitizeStoryHtml)
	.refine((html) => textLength(html) >= 50, 'Deine Geschichte muss mindestens 50 Zeichen haben.');

export const storyTitle = z
	.string()
	.trim()
	.min(3, 'Dein Titel muss mindestens 3 Zeichen haben.')
	.max(200, 'Dein Titel darf höchstens 200 Zeichen haben');

// Required: CC BY-SA demands attribution. Pseudonyms are fine.
export const storyAuthorName = z
	.string()
	.trim()
	.min(1, 'Bitte gib einen Namen an – ein Pseudonym ist völlig in Ordnung.')
	.max(100, 'Der Name darf höchstens 100 Zeichen haben.');

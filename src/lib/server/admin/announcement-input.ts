import { z } from 'zod';
import { announcementLengthError } from '#lib/utils/social-text.ts';
import type { AnnouncementInput } from './announcements.ts';

const schema = z.object({
	title: z
		.string()
		.trim()
		.min(1, 'Bitte einen Titel eingeben.')
		// The title is one line in every post and on the image
		.refine((title) => !/[\r\n]/.test(title), 'Der Titel muss in eine Zeile passen.'),
	body: z.string().trim().min(1, 'Bitte einen Text eingeben.'),
	linkUrl: z
		.string()
		.trim()
		.refine(
			(url) => url === '' || /^https?:\/\/\S+$/.test(url),
			'Der Link muss mit https:// beginnen.'
		)
});

export type InputResult =
	| { ok: true; input: AnnouncementInput }
	| { ok: false; message: string; values: { title: string; body: string; linkUrl: string } };

/**
 * Validates the announcement form, including the hard length limit, so nothing
 * that would have to be shortened on any platform can be saved.
 */
export async function readAnnouncementInput(request: Request): Promise<InputResult> {
	const form = await request.formData();
	const values = {
		title: String(form.get('title') ?? ''),
		// Browsers submit textarea line breaks as \r\n
		body: String(form.get('body') ?? '').replace(/\r\n/g, '\n'),
		linkUrl: String(form.get('linkUrl') ?? '')
	};

	const parsed = schema.safeParse(values);
	if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message, values };

	const { title, body, linkUrl } = parsed.data;
	const lengthError = announcementLengthError(title, body);
	if (lengthError) return { ok: false, message: lengthError, values };

	return { ok: true, input: { title, body, linkUrl: linkUrl || null } };
}

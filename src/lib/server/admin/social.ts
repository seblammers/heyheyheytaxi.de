import { error, fail } from '@sveltejs/kit';
import { z } from 'zod';
import {
	renderAnnouncementInstagramImage,
	renderInstagramImage,
	renderOgImage
} from '#lib/server/og.ts';
import { socialConfig } from '#lib/server/social/config.ts';
import { socialStoryFrom } from '#lib/server/social/source.ts';
import { applyDeliveryAction } from '#lib/server/social/store.ts';
import { announcementSequence, getAnnouncement } from './announcements.ts';
import { getPost } from './posts.ts';

const deliveryInput = z.object({
	postId: z.uuid(),
	platform: z.enum(['mastodon', 'bluesky', 'instagram']),
	action: z.enum(['retry', 'skip', 'markSent']),
	// Only for markSent; https only, as it becomes a link in the admin
	externalUrl: z
		.union([z.literal(''), z.url({ protocol: /^https$/, error: 'Nur https-Links.' })])
		.optional()
});

const notAllowed = {
	retry: 'Nur fehlgeschlagene oder übersprungene Posts lassen sich neu planen.',
	skip: 'Nur geplante oder fehlgeschlagene Posts lassen sich überspringen.',
	markSent: 'Nur fehlgeschlagene Posts lassen sich als gepostet markieren.'
} as const;

/**
 * Form action body shared by the story and announcement detail pages and the social
 * overview: retry, skip or mark as sent (rules in #lib/server/social/rules.ts).
 */
export async function changeDelivery(request: Request) {
	const parsed = deliveryInput.safeParse(Object.fromEntries(await request.formData()));
	if (!parsed.success) {
		const urlIssue = parsed.error.issues.find((issue) => issue.path[0] === 'externalUrl');
		return fail(400, {
			message: urlIssue ? 'Ungültiger Link: nur https-Links.' : 'Ungültige Anfrage.'
		});
	}

	const { postId, platform, action, externalUrl } = parsed.data;
	const key = { site: socialConfig.site, postId, platform };
	if (!(await applyDeliveryAction(key, action, { externalUrl: externalUrl || null }))) {
		return fail(409, { message: notAllowed[action] });
	}
	return { changed: platform, action };
}

type ImageFormat = 'og' | 'instagram';

function render(format: ImageFormat, title: string, text: string, cta?: string) {
	return format === 'og' ? renderOgImage(title, text, cta) : renderInstagramImage(title, text, cta);
}

/**
 * Story images for the admin, for any status: the public image routes only serve
 * approved stories, but moderation needs to see them before approving.
 */
export async function adminStoryImage(id: string, format: ImageFormat) {
	if (!z.uuid().safeParse(id).success) error(404, 'Nicht gefunden');
	const post = await getPost(id);
	if (!post) error(404, 'Nicht gefunden');

	// Same title and preview as the social posts and the public images
	const { title, preview, imageCta } = socialStoryFrom(post);
	return render(format, title, preview, imageCta);
}

/** Announcement images for the admin, drafts included; no author, no CTA */
export async function adminAnnouncementImage(id: string, format: ImageFormat) {
	if (!z.uuid().safeParse(id).success) error(404, 'Nicht gefunden');
	const announcement = await getAnnouncement(id);
	if (!announcement) error(404, 'Nicht gefunden');
	return format === 'og'
		? renderOgImage(announcement.title, announcement.body)
		: renderAnnouncementInstagramImage(announcement, await announcementSequence(id));
}

import { error, fail } from '@sveltejs/kit';
import { z } from 'zod';
import {
	renderAnnouncementInstagramImage,
	renderInstagramImage,
	renderOgImage
} from '#lib/server/og.ts';
import { socialConfig } from '#lib/server/social/config.ts';
import { socialStoryFrom } from '#lib/server/social/source.ts';
import { requeueDelivery } from '#lib/server/social/store.ts';
import { announcementSequence, getAnnouncement } from './announcements.ts';
import { getPost } from './posts.ts';

const retryInput = z.object({
	postId: z.uuid(),
	platform: z.enum(['mastodon', 'bluesky', 'instagram'])
});

/** Form action body shared by the story detail page and the social overview */
export async function retryDelivery(request: Request) {
	const parsed = retryInput.safeParse(Object.fromEntries(await request.formData()));
	if (!parsed.success) return fail(400, { message: 'Ungültige Anfrage.' });

	const { postId, platform } = parsed.data;
	const requeued = await requeueDelivery({ site: socialConfig.site, post_id: postId, platform });
	if (!requeued) {
		return fail(409, {
			message: 'Nur fehlgeschlagene oder übersprungene Posts lassen sich neu planen.'
		});
	}
	return { requeued: platform };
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

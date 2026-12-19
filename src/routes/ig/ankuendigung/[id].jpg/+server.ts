import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { announcementSequence, getReadyAnnouncement } from '#lib/server/admin/announcements.ts';
import { renderAnnouncementInstagramImage } from '#lib/server/og.ts';
import type { RequestHandler } from './$types';

// Public portrait JPEG of a released announcement: the image_url Instagram fetches.
// Drafts stay private (404), same rule as unapproved stories in /ig/lesen/[slug].jpg.
export const GET: RequestHandler = async ({ params }) => {
	if (!z.uuid().safeParse(params.id).success) error(404, 'Nicht gefunden');
	const announcement = await getReadyAnnouncement(params.id);
	if (!announcement) error(404, 'Nicht gefunden');
	return renderAnnouncementInstagramImage(announcement, await announcementSequence(params.id));
};

import { error } from '@sveltejs/kit';
import { adminStoryImage } from '#lib/server/admin/social.ts';
import type { RequestHandler } from './$types';

// Instagram JPEG of any story, behind the admin guard (hooks.server.ts)
export const GET: RequestHandler = ({ params, locals }) => {
	if (!locals.admin) error(404, 'Nicht gefunden');
	return adminStoryImage(params.id, 'instagram');
};

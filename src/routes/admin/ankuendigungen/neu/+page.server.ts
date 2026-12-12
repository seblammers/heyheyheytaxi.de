import { fail, redirect } from '@sveltejs/kit';
import { createAnnouncement } from '#lib/server/admin/announcements.ts';
import { readAnnouncementInput } from '#lib/server/admin/announcement-input.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request }) => {
		const result = await readAnnouncementInput(request);
		if (!result.ok) return fail(400, { message: result.message, values: result.values });

		const id = await createAnnouncement(result.input);
		redirect(303, `/admin/ankuendigungen/${id}`);
	}
};

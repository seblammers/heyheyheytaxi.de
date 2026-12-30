import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import {
	deleteDraft,
	getAnnouncement,
	releaseAnnouncement,
	updateDraft,
	withdrawAnnouncement
} from '#lib/server/admin/announcements.ts';
import { readAnnouncementInput } from '#lib/server/admin/announcement-input.ts';
import { changeDelivery } from '#lib/server/admin/social.ts';
import { enabledPlatforms, socialConfig } from '#lib/server/social/config.ts';
import { deleteUnsentDeliveries, deliveriesForPost } from '#lib/server/social/store.ts';
import type { Actions, PageServerLoad } from './$types';

function validId(id: string) {
	if (!z.uuid().safeParse(id).success) error(404, 'Ankündigung nicht gefunden');
	return id;
}

export const load: PageServerLoad = async ({ params }) => {
	const announcement = await getAnnouncement(validId(params.id));
	if (!announcement) error(404, 'Ankündigung nicht gefunden');

	return {
		announcement,
		deliveries: await deliveriesForPost(socialConfig.site, announcement.id),
		social: {
			mode: socialConfig.mode,
			site: socialConfig.site,
			delayMinutes: socialConfig.delayMinutes,
			enabled: enabledPlatforms().enabled
		}
	};
};

const notDraft = () =>
	fail(409, { message: 'Nur Entwürfe lassen sich ändern. Erst zurückziehen.', values: undefined });

export const actions: Actions = {
	save: async ({ params, request }) => {
		const result = await readAnnouncementInput(request);
		if (!result.ok) return fail(400, { message: result.message, values: result.values });
		if (!(await updateDraft(validId(params.id), result.input))) return notDraft();
		return { saved: true };
	},

	// Saves and releases in one step, so what you see in the form is what gets posted
	release: async ({ params, request }) => {
		const id = validId(params.id);
		const result = await readAnnouncementInput(request);
		if (!result.ok) return fail(400, { message: result.message, values: result.values });
		if (!(await updateDraft(id, result.input))) return notDraft();
		await releaseAnnouncement(id);
		return { released: true };
	},

	withdraw: async ({ params }) => {
		const id = validId(params.id);
		const deliveries = await deliveriesForPost(socialConfig.site, id);
		if (
			deliveries.some((delivery) => delivery.status === 'sent' || delivery.status === 'sending')
		) {
			return fail(409, {
				message: 'Schon (teilweise) gepostet. Posts bitte direkt auf den Plattformen löschen.',
				values: undefined
			});
		}
		await withdrawAnnouncement(id);
		// Fresh rows (and a fresh delay) if it's released again
		await deleteUnsentDeliveries(socialConfig.site, id);
		return { withdrawn: true };
	},

	delete: async ({ params }) => {
		const id = validId(params.id);
		if (!(await deleteDraft(id))) return notDraft();
		await deleteUnsentDeliveries(socialConfig.site, id);
		redirect(303, '/admin/ankuendigungen');
	},

	delivery: ({ request }) => changeDelivery(request)
};

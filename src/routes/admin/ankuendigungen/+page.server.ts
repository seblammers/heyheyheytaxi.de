import { listAnnouncements } from '#lib/server/admin/announcements.ts';
import { socialConfig } from '#lib/server/social/config.ts';
import { deliveriesForSource } from '#lib/server/social/store.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [announcements, deliveries] = await Promise.all([
		listAnnouncements(),
		deliveriesForSource(socialConfig.site, 'announcement')
	]);
	return {
		announcements: announcements.map((announcement) => ({
			...announcement,
			deliveries: deliveries.filter((delivery) => delivery.post_id === announcement.id)
		}))
	};
};

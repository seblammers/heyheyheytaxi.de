import { retryDelivery } from '#lib/server/admin/social.ts';
import { enabledPlatforms, socialConfig } from '#lib/server/social/config.ts';
import { openDeliveries } from '#lib/server/social/store.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({
	deliveries: await openDeliveries(socialConfig.site),
	social: {
		mode: socialConfig.mode,
		site: socialConfig.site,
		delayMinutes: socialConfig.delayMinutes,
		enabled: enabledPlatforms().enabled
	}
});

export const actions: Actions = {
	retry: ({ request }) => retryDelivery(request)
};

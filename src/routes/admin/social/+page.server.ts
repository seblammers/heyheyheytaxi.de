import { changeDelivery } from '#lib/server/admin/social.ts';
import { enabledPlatforms, socialConfig } from '#lib/server/social/config.ts';
import { openDeliveries, recentDeliveries } from '#lib/server/social/store.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	// ?ansicht=verlauf: sent and skipped rows instead of the open ones
	const history = url.searchParams.get('ansicht') === 'verlauf';
	return {
		history,
		deliveries: await (history ? recentDeliveries : openDeliveries)(socialConfig.site),
		social: {
			mode: socialConfig.mode,
			site: socialConfig.site,
			delayMinutes: socialConfig.delayMinutes,
			enabled: enabledPlatforms().enabled
		}
	};
};

export const actions: Actions = {
	delivery: ({ request }) => changeDelivery(request)
};

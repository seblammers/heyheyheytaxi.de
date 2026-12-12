import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { getPost } from '#lib/server/admin/posts.ts';
import { retryDelivery } from '#lib/server/admin/social.ts';
import { adapters } from '#lib/server/social/adapters/index.ts';
import { enabledPlatforms, socialConfig } from '#lib/server/social/config.ts';
import { socialStoryFrom } from '#lib/server/social/source.ts';
import { deliveriesForPost } from '#lib/server/social/store.ts';
import { platformLimits } from '#lib/server/social/text.ts';
import type { SocialPlatform } from '#lib/server/social/types.ts';
import type { Actions, PageServerLoad } from './$types';

const platforms: SocialPlatform[] = ['mastodon', 'bluesky', 'instagram'];

export const load: PageServerLoad = async ({ params }) => {
	if (!z.uuid().safeParse(params.id).success) error(404, 'Geschichte nicht gefunden');
	const post = await getPost(params.id);
	if (!post) error(404, 'Geschichte nicht gefunden');

	// The exact texts the adapters would post right now
	const story = socialStoryFrom(post);
	const previews = await Promise.all(
		platforms.map(async (platform) => {
			const text = await adapters[platform].text(story);
			const { limit, measure } = platformLimits[platform];
			return { platform, text, length: measure(text), limit };
		})
	);

	return {
		post,
		previews,
		deliveries: await deliveriesForPost(socialConfig.site, post.id),
		social: {
			mode: socialConfig.mode,
			site: socialConfig.site,
			delayMinutes: socialConfig.delayMinutes,
			enabled: enabledPlatforms().enabled
		}
	};
};

export const actions: Actions = {
	retry: ({ request }) => retryDelivery(request)
};

import { createHash } from 'node:crypto';
import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import {
	deletePostByAdmin,
	getPost,
	removeAuthorEmail,
	updatePostByAdmin
} from '#lib/server/admin/posts.ts';
import { changeDelivery } from '#lib/server/admin/social.ts';
import { adapters } from '#lib/server/social/adapters/index.ts';
import { enabledPlatforms, socialConfig } from '#lib/server/social/config.ts';
import { socialStoryFrom } from '#lib/server/social/source.ts';
import { deliveriesForPost } from '#lib/server/social/store.ts';
import { storyAuthorName, storyContent, storyTitle } from '#lib/server/story-input.ts';
import { platformLimits } from '#lib/utils/social-text.ts';
import type { SocialPlatform } from '#lib/server/social/types.ts';
import type { Actions, PageServerLoad } from './$types';

const platforms: SocialPlatform[] = ['mastodon', 'bluesky', 'instagram'];

function validId(id: string) {
	if (!z.uuid().safeParse(id).success) error(404, 'Geschichte nicht gefunden');
	return id;
}

const gone = () => fail(404, { message: 'Die Geschichte gibt es nicht mehr.' });

// Same rules as for authors (#lib/server/story-input.ts)
const storyEdit = z.object({
	title: storyTitle,
	content: storyContent,
	authorName: storyAuthorName
});

export const load: PageServerLoad = async ({ params }) => {
	const post = await getPost(validId(params.id));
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
		// Changes with the text, so the preview images reload after an edit
		imageVersion: createHash('sha256')
			.update(`${post.title}\n${post.authorName}\n${post.content}`)
			.digest('hex')
			.slice(0, 8),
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
	edit: async ({ params, request }) => {
		const parsed = storyEdit.safeParse(Object.fromEntries(await request.formData()));
		if (!parsed.success) {
			return fail(400, { message: parsed.error.issues.map((issue) => issue.message).join(' ') });
		}
		if (!(await updatePostByAdmin(validId(params.id), parsed.data))) return gone();
		return { saved: true };
	},

	removeEmail: async ({ params }) => {
		if (!(await removeAuthorEmail(validId(params.id)))) return gone();
		return { emailRemoved: true };
	},

	delete: async ({ params }) => {
		if (!(await deletePostByAdmin(validId(params.id)))) return gone();
		redirect(303, '/admin/geschichten');
	},

	delivery: ({ request }) => changeDelivery(request)
};

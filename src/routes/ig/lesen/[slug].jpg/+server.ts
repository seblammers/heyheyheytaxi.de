import { storyImageCta } from '#lib/seo.ts';
import { findApprovedStory, renderInstagramImage } from '#lib/server/og.ts';
import type { RequestHandler } from './$types';

// Portrait JPEG of a story card, meant as the public image_url for the Instagram API
export const GET: RequestHandler = async ({ params }) => {
	const { title, preview } = await findApprovedStory(params.slug);
	return renderInstagramImage(title, preview, storyImageCta);
};

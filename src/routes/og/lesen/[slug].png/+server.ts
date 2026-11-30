import { storyImageCta } from '#lib/seo.ts';
import { findApprovedStory, renderOgImage } from '#lib/server/og.ts';
import type { RequestHandler } from './$types';

// Only approved stories get an image: pending or rejected titles must not be
// publicly rendered (moderation hasn't cleared them)
export const GET: RequestHandler = async ({ params }) => {
	const { title, preview } = await findApprovedStory(params.slug);
	return renderOgImage(title, preview, storyImageCta);
};

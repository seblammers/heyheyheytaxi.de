import { createHash, timingSafeEqual } from 'node:crypto';
import { DATABASE_URL } from '$app/env/private';
import { socialConfig } from '#lib/server/social/config.ts';
import { runSocialPosting } from '#lib/server/social/dispatcher.ts';
import type { RequestHandler } from './$types';

/** Constant-time compare; hashing first makes both sides the same length */
function isAuthorized(header: string | null, secret: string): boolean {
	const digest = (value: string) => createHash('sha256').update(value).digest();
	return timingSafeEqual(digest(header ?? ''), digest(`Bearer ${secret}`));
}

// Triggered every 15 minutes by a Coolify Scheduled Task (see
// plans/social-posting-implementation.md §8). GET on purpose: no CSRF origin check.
// ?dry=1 runs every read-only step and returns texts and preflight results
// without writing or posting; &igContainer=1 also creates an unpublished IG container.
export const GET: RequestHandler = async ({ request, url }) => {
	const secret = socialConfig.cronSecret;
	if (!secret || !DATABASE_URL) {
		console.error('[social] SOCIAL_CRON_SECRET or DATABASE_URL is not set');
		return Response.json({ error: 'Not configured' }, { status: 503 });
	}
	if (!isAuthorized(request.headers.get('authorization'), secret)) {
		return Response.json({ error: 'Unauthorized' }, { status: 401 });
	}

	const dry = url.searchParams.get('dry') === '1' || socialConfig.mode === 'dry';
	if (socialConfig.mode === 'off' && !dry) return Response.json({ mode: 'off' });

	try {
		const summary = await runSocialPosting({
			dry,
			igContainer: url.searchParams.get('igContainer') === '1'
		});
		if (!summary) return Response.json({ skipped: 'busy' }, { status: 409 });
		return Response.json(summary);
	} catch (error) {
		console.error('[social] Run failed:', error);
		return Response.json({ error: 'Run failed, see server log' }, { status: 500 });
	}
};

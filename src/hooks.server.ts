import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { ADMIN_USERNAME, ADMIN_PASSWORD } from '$app/env/private';
import { runMigrations } from '#lib/server/db/index.ts';
import {
	credentialsMatch,
	isAdminPath,
	parseBasicAuth,
	unauthorizedResponse
} from '#lib/server/admin/auth.ts';
import { checkRateLimit, getClientIP, isRateLimited } from '#lib/server/utils/rateLimit.ts';

/**
 * Guards everything under /admin with HTTP Basic Auth (plans/admin-plan.md §2).
 * The admin only uses load functions and form actions, which all live under
 * /admin; remote functions (/_app/remote/…) would bypass this check.
 */
const guardAdmin: Handle = async ({ event, resolve }) => {
	if (!isAdminPath(event.url.pathname)) return resolve(event);

	// Not configured = no admin on this deployment
	if (!ADMIN_USERNAME || !ADMIN_PASSWORD) return new Response('Not Found', { status: 404 });

	const rateLimitKey = `admin:${getClientIP(event.request)}`;
	if (isRateLimited(rateLimitKey)) {
		return new Response('Zu viele Versuche. Bitte später erneut.', { status: 429 });
	}

	const header = event.request.headers.get('authorization');
	const given = parseBasicAuth(header);
	if (!credentialsMatch(given, { username: ADMIN_USERNAME, password: ADMIN_PASSWORD })) {
		// The browser's first request never carries credentials; only real attempts count
		if (header) checkRateLimit(rateLimitKey);
		return unauthorizedResponse();
	}

	event.locals.admin = true;
	const response = await resolve(event);
	response.headers.set('Cache-Control', 'private, no-store');
	response.headers.set('X-Robots-Tag', 'noindex, nofollow');
	return response;
};

export const handle = guardAdmin;

/**
 * Brings the schema up to date before the first request. A failing migration stops
 * the server, so the Coolify healthcheck keeps the old container serving
 * (plans/supabase-to-postgres_v1.md D3). Migrations must stay backward compatible:
 * the old container keeps running against the new schema until the switch.
 */
export const init: ServerInit = async () => {
	await runMigrations();
	console.log('[db] Migrations up to date');
};

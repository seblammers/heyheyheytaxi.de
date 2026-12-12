// HTTP Basic Auth for /admin (see plans/admin-plan.md §2). Pure (no $app imports),
// so it can be unit-tested; hooks.server.ts passes in the configured credentials.
import { createHash, timingSafeEqual } from 'node:crypto';

export const ADMIN_REALM = 'heyheyheytaxi admin';

export type Credentials = { username: string; password: string };

/** True for /admin and everything below it, but not for e.g. /administration */
export function isAdminPath(pathname: string): boolean {
	return pathname === '/admin' || pathname.startsWith('/admin/');
}

/** Reads "Basic base64(user:password)"; null if missing or malformed */
export function parseBasicAuth(header: string | null): Credentials | null {
	const match = header?.match(/^Basic\s+([A-Za-z0-9+/=]+)\s*$/i);
	if (!match) return null;
	const decoded = Buffer.from(match[1], 'base64').toString('utf8');
	// The password may contain ":", the username may not (RFC 7617)
	const separator = decoded.indexOf(':');
	if (separator < 0) return null;
	return { username: decoded.slice(0, separator), password: decoded.slice(separator + 1) };
}

/** Constant-time compare; hashing first makes both sides the same length */
function safeEqual(a: string, b: string): boolean {
	const digest = (value: string) => createHash('sha256').update(value).digest();
	return timingSafeEqual(digest(a), digest(b));
}

export function credentialsMatch(given: Credentials | null, expected: Credentials): boolean {
	if (!given) return false;
	// Both compared every time, so the response time doesn't reveal which one was wrong
	const userOk = safeEqual(given.username, expected.username);
	const passwordOk = safeEqual(given.password, expected.password);
	return userOk && passwordOk;
}

export function unauthorizedResponse(): Response {
	return new Response('Anmeldung erforderlich', {
		status: 401,
		headers: {
			'WWW-Authenticate': `Basic realm="${ADMIN_REALM}", charset="UTF-8"`,
			'Cache-Control': 'no-store'
		}
	});
}

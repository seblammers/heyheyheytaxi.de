import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

// Second line of defense: hooks.server.ts already answers unauthenticated
// requests, but if the hook were ever bypassed or misconfigured, nothing renders.
export const load: LayoutServerLoad = ({ locals }) => {
	if (!locals.admin) error(404, 'Nicht gefunden');
};

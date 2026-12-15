import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { RequestHandler } from './$types';

// The RSS page moved into /taxi-funk; old links and shared posts keep working
export const GET: RequestHandler = () => {
	redirect(301, `${resolve('/taxi-funk')}#rss`);
};

import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { countPosts, listPosts, searchPosts, setPostStatus } from '#lib/server/admin/posts.ts';
import { isTab, tabs, type Tab } from './tabs.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	// ?suche=…: matches in every status (title, slug, author name, email), instead of a tab
	const query = url.searchParams.get('suche')?.trim().slice(0, 100) || null;
	const requested = url.searchParams.get('status');
	const tab: Tab | null = query ? null : isTab(requested) ? requested : 'offen';
	const [posts, counts] = await Promise.all([
		query ? searchPosts(query) : listPosts(tabs[tab ?? 'offen'].status),
		countPosts()
	]);
	return { tab, query, posts, counts };
};

const statusChange = z.object({
	id: z.uuid(),
	status: z.enum(['pending', 'approved', 'rejected'])
});

export const actions: Actions = {
	// One action for approve, reject and reopen: it only ever changes the status
	status: async ({ request }) => {
		const parsed = statusChange.safeParse(Object.fromEntries(await request.formData()));
		if (!parsed.success) return fail(400, { message: 'Ungültige Anfrage.' });

		const { id, status } = parsed.data;
		if (!(await setPostStatus(id, status))) {
			return fail(404, { message: 'Die Geschichte gibt es nicht mehr.' });
		}
		return { id, status };
	}
};

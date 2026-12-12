import type { PostStatus } from '#lib/server/admin/posts.ts';

// German URL values for the tabs, e.g. /admin/geschichten?status=freigegeben
// (separate module: +page.server.ts may only export SvelteKit's own names)
export const tabs = {
	offen: { status: 'pending', label: 'Offen' },
	freigegeben: { status: 'approved', label: 'Freigegeben' },
	abgelehnt: { status: 'rejected', label: 'Abgelehnt' }
} as const satisfies Record<string, { status: PostStatus; label: string }>;

export type Tab = keyof typeof tabs;

export function isTab(value: string | null): value is Tab {
	return value !== null && Object.hasOwn(tabs, value);
}

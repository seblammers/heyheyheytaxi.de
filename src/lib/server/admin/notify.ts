import { count, eq } from 'drizzle-orm';
import { NOTIFY_TO_EMAIL } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { posts } from '#lib/server/db/schema.ts';
import { absoluteUrl } from '#lib/server/feed-utils.ts';
import { sendEmail } from '#lib/server/mail.ts';
import { site } from '#lib/site.ts';

/**
 * Tells the moderator that a story waits, but only when the queue was empty before:
 * one mail per "something to do", not one per story. Call it after a story became
 * `pending` (new submission, or an edit of a published or rejected story).
 *
 * Replaces the Supabase trigger `on_post_insert` (plans/supabase-to-postgres_v1.md P15).
 * Never throws: a broken mailer must not fail the submission or the edit.
 */
export async function notifyModeration(): Promise<void> {
	if (!NOTIFY_TO_EMAIL) {
		console.error('[moderation] Notification not sent, NOTIFY_TO_EMAIL is not set');
		return;
	}
	try {
		const [{ pending }] = await db()
			.select({ pending: count() })
			.from(posts)
			.where(eq(posts.status, 'pending'));
		if (pending !== 1) return;

		await sendEmail({
			to: NOTIFY_TO_EMAIL,
			subject: `Neue Geschichte wartet auf Freigabe (${new URL(site.url).host})`,
			text: ['Eine Geschichte wartet auf Freigabe:', absoluteUrl('/admin/geschichten')].join('\n')
		});
	} catch (error) {
		console.error('[moderation] Notification failed:', error);
	}
}

import { NOTIFY_TO_EMAIL } from '$app/env/private';
import { absoluteUrl } from '#lib/server/feed-utils.ts';
import { sendEmail } from '#lib/server/mail.ts';

/**
 * Email about something that needs a human. Never throws: a broken mailer must
 * not stop the run or change the delivery state.
 */
export async function sendAlert(subject: string, lines: string[]): Promise<void> {
	if (!NOTIFY_TO_EMAIL) {
		console.error('[social] Alert not sent, NOTIFY_TO_EMAIL is not set:', subject);
		return;
	}
	try {
		await sendEmail({
			to: NOTIFY_TO_EMAIL,
			subject: `Social Posting: ${subject}`,
			text: [...lines, '', `Status: ${absoluteUrl('/admin/social')}`].join('\n')
		});
	} catch (error) {
		console.error('[social] Alert email failed:', error);
	}
}

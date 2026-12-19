import { describe, expect, it } from 'vitest';
import { announcementLogoPose } from './announcement-logo.ts';

describe('announcementLogoPose', () => {
	it('gives consecutive announcements different poses', () => {
		const styles = Array.from({ length: 6 }, (_, i) => announcementLogoPose(i).style);
		expect(new Set(styles).size).toBe(6);
	});

	it('cycles once all poses are used', () => {
		expect(announcementLogoPose(6)).toBe(announcementLogoPose(0));
	});
});

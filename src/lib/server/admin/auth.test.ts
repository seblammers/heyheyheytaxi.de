import { describe, expect, it } from 'vitest';
import { credentialsMatch, isAdminPath, parseBasicAuth, unauthorizedResponse } from './auth.ts';

const header = (value: string) => `Basic ${Buffer.from(value).toString('base64')}`;
const expected = { username: 'admin', password: 'geheim:mit:doppelpunkt' };

describe('isAdminPath', () => {
	it('matches /admin and below only', () => {
		expect(isAdminPath('/admin')).toBe(true);
		expect(isAdminPath('/admin/geschichten')).toBe(true);
		expect(isAdminPath('/administration')).toBe(false);
		expect(isAdminPath('/lesen/admin')).toBe(false);
	});
});

describe('parseBasicAuth', () => {
	it('splits at the first colon only', () => {
		expect(parseBasicAuth(header('admin:geheim:mit:doppelpunkt'))).toEqual(expected);
	});

	it('handles umlauts (UTF-8)', () => {
		expect(parseBasicAuth(header('jörg:päßwort'))).toEqual({
			username: 'jörg',
			password: 'päßwort'
		});
	});

	it('rejects missing or malformed headers', () => {
		expect(parseBasicAuth(null)).toBeNull();
		expect(parseBasicAuth('Bearer abc')).toBeNull();
		expect(parseBasicAuth(header('no-colon'))).toBeNull();
	});
});

describe('credentialsMatch', () => {
	it('accepts only the exact pair', () => {
		expect(credentialsMatch(expected, expected)).toBe(true);
		expect(credentialsMatch({ ...expected, password: 'falsch' }, expected)).toBe(false);
		expect(credentialsMatch({ ...expected, username: 'Admin' }, expected)).toBe(false);
		expect(credentialsMatch(null, expected)).toBe(false);
	});
});

describe('unauthorizedResponse', () => {
	it('asks the browser for credentials', () => {
		const response = unauthorizedResponse();
		expect(response.status).toBe(401);
		expect(response.headers.get('WWW-Authenticate')).toContain('Basic realm=');
	});
});

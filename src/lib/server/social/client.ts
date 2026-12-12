import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { socialConfig } from './config.ts';

let client: SupabaseClient | undefined;

/**
 * Service-role client: bypasses RLS, which social_deliveries needs (RLS on, no
 * policies). Server-only and lazy, because the Docker build runs without env vars.
 * First step of the Supabase lockdown (plans/project-status.md §6).
 */
export function serviceClient(): SupabaseClient {
	if (client) return client;
	if (!PUBLIC_SUPABASE_URL) throw new Error('PUBLIC_SUPABASE_URL is not set');
	if (!socialConfig.serviceRoleKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');

	client = createClient(PUBLIC_SUPABASE_URL, socialConfig.serviceRoleKey, {
		auth: { autoRefreshToken: false, persistSession: false }
	});
	return client;
}

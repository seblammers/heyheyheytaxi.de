import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';

let client: SupabaseClient | undefined;

/**
 * Service-role client: bypasses RLS, which social_deliveries needs (RLS on, no
 * policies). Server-only and lazy, because the Docker build runs without env vars.
 * Used by social posting and the admin; first step of the Supabase lockdown
 * (plans/project-status.md §6).
 */
export function serviceClient(): SupabaseClient {
	if (client) return client;
	if (!PUBLIC_SUPABASE_URL) throw new Error('PUBLIC_SUPABASE_URL is not set');
	if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');

	client = createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
		auth: { autoRefreshToken: false, persistSession: false }
	});
	return client;
}

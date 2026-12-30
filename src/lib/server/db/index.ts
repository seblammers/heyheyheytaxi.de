import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { DATABASE_URL } from '$app/env/private';
import * as schema from './schema.ts';

type Database = PostgresJsDatabase<typeof schema>;

let client: postgres.Sql | undefined;
let database: Database | undefined;

/**
 * The only way into the database (plans/supabase-to-postgres_v1.md §3). Server-only
 * and lazy, because the Docker build runs without env vars.
 */
export function db(): Database {
	if (database) return database;
	if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

	// One container, low traffic: a small pool is plenty
	client = postgres(DATABASE_URL, { max: 5, onnotice: () => {} });
	database = drizzle(client, { schema });
	// adapter-node emits this on SIGTERM/SIGINT, so open connections close cleanly
	process.once('sveltekit:shutdown', () => void client?.end({ timeout: 5 }));
	return database;
}

/**
 * Applies the SQL files in drizzle/ that haven't run yet (tracked in
 * drizzle.__drizzle_migrations). Called once on server start; the folder is
 * resolved from the working directory, which is the app root locally and in Docker.
 */
export async function runMigrations(): Promise<void> {
	await migrate(db(), { migrationsFolder: 'drizzle' });
}

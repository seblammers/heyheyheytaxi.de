import type { Adapter, SocialPlatform } from '../types.ts';
import { bluesky } from './bluesky.ts';
import { instagram } from './instagram.ts';
import { mastodon } from './mastodon.ts';

/** All platform adapters; used by the dispatcher and the admin preview */
export const adapters: Record<SocialPlatform, Adapter> = { mastodon, bluesky, instagram };

import { getNowPlaying } from '#lib/server/azuracast.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => ({
	email: locals.email!,
	nowPlaying: await getNowPlaying(fetch)
});

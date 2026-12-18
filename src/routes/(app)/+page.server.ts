import { getNowPlaying } from '#lib/server/azuracast.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => ({
	nowPlaying: await getNowPlaying(fetch)
});

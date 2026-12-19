import { getNowPlaying } from '#lib/server/azuracast.ts';
import { latestNowPlaying } from '#lib/server/nowplaying.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => ({
	nowPlaying: latestNowPlaying() ?? (await getNowPlaying(fetch))
});

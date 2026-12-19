import { AZURACAST_API_KEY, AZURACAST_URL, STATION } from '$app/env/private';
import type { NowPlaying, Track } from '#lib/types.ts';

const station = encodeURIComponent(STATION);

type ApiSong = { id: string; text: string; artist: string; title: string; album: string; art: string };
type ApiTrack = { played_at: number; duration: number; elapsed?: number; song: ApiSong };
type ApiMedia = { song_id: string; artist: string; title: string; art: string };

// A song AutoDJ played from the library has its cover at http://127.0.0.1/api/station/<station>/art/<id>.
const LIBRARY_ART = /^\/api\/station\/[^/]+\/art\/([^/]+)$/;

// Library covers reach listeners through /art/<id>. Anything else AzuraCast serves (its placeholder,
// a DJ's picture) goes through the proxy in server.js by path; covers from outside services stay as they are.
function art(url: string): string {
	if (!url) return '';
	const parsed = new URL(url, AZURACAST_URL);
	const id = parsed.pathname.match(LIBRARY_ART)?.[1];
	if (id) return `/art/${encodeURIComponent(decodeURIComponent(id))}`;
	if (parsed.origin === new URL(AZURACAST_URL).origin) return parsed.pathname + parsed.search;
	return parsed.href;
}

const track = (item: ApiTrack, cover: string): Track => ({
	title: item.song.title || item.song.text,
	artist: item.song.artist,
	album: item.song.album,
	art: art(cover),
	playedAt: item.played_at,
	duration: item.duration
});

const normalise = (text: string | null | undefined) =>
	(text ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

// AzuraCast links only the songs AutoDJ queued to the library. A live DJ's song is just the text the DJ
// software sends, so it comes with the placeholder cover. Find that song in the library and use its cover.
// Results are kept per song so the 15 s poll doesn't search every time.
const libraryCovers = new Map<string, string | null>();

async function findLibraryCover(song: ApiSong): Promise<string | null> {
	if (!AZURACAST_API_KEY || !song.title) return null;
	if (libraryCovers.has(song.id)) return libraryCovers.get(song.id)!;

	const url = `${AZURACAST_URL}/api/station/${station}/files?searchPhrase=${encodeURIComponent(song.title)}`;
	const response = await fetch(url, {
		headers: { 'x-api-key': AZURACAST_API_KEY },
		signal: AbortSignal.timeout(5000)
	}).catch(() => null);
	if (!response?.ok) return null; // not remembered: tried again on the next poll

	const body = await response.json().catch(() => null);
	const files: ApiMedia[] = Array.isArray(body) ? body : (body?.rows ?? []);
	const artist = normalise(song.artist);
	const title = normalise(song.title);
	const match =
		files.find((file) => file.song_id === song.id) ??
		files.find((file) => normalise(file.title) === title && normalise(file.artist) === artist) ??
		(artist ? files.find((file) => normalise(file.title) === title && normalise(file.artist).includes(artist)) : undefined);

	const cover = match?.art || null;
	if (libraryCovers.size > 500) libraryCovers.clear();
	libraryCovers.set(song.id, cover);
	return cover;
}

const coverOf = async ({ song }: ApiTrack) =>
	LIBRARY_ART.test(new URL(song.art || '/', AZURACAST_URL).pathname)
		? song.art
		: ((await findLibraryCover(song)) ?? song.art);

export async function getNowPlaying(fetch: typeof globalThis.fetch): Promise<NowPlaying | null> {
	const response = await fetch(`${AZURACAST_URL}/api/nowplaying/${station}`).catch(() => null);
	if (!response?.ok) return null;
	return toNowPlaying(await response.json());
}

/** Turns AzuraCast's now-playing data (from the API or its live feed) into ours. */
export async function toNowPlaying(data: any): Promise<NowPlaying> {
	const history: ApiTrack[] = data.song_history.slice(0, 5);
	const [current, ...previous] = await Promise.all([data.now_playing, ...history].map(coverOf));

	return {
		name: data.station.name,
		description: data.station.description,
		listeners: data.listeners.current,
		live: data.live.is_live ? data.live.streamer_name || 'En directo' : null,
		online: data.is_online,
		current: { ...track(data.now_playing, current), elapsed: data.now_playing.elapsed },
		history: history.map((item, i) => track(item, previous[i]))
	};
}

export function fetchArt(id: string) {
	return fetch(`${AZURACAST_URL}/api/station/${station}/art/${encodeURIComponent(id)}`);
}

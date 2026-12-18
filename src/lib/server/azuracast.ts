import { AZURACAST_URL, STATION } from '$app/env/private';
import type { NowPlaying, Track } from '#lib/types.ts';

const station = encodeURIComponent(STATION);

type ApiSong = { text: string; artist: string; title: string; album: string; art: string };
type ApiTrack = { played_at: number; duration: number; elapsed?: number; song: ApiSong };

// AzuraCast returns art as http://127.0.0.1/api/station/<station>/art/<id>; listeners get it through /art/<id>.
const art = (url: string) => `/art/${encodeURIComponent(url.split('/').pop()!)}`;

const track = (item: ApiTrack): Track => ({
	title: item.song.title || item.song.text,
	artist: item.song.artist,
	album: item.song.album,
	art: art(item.song.art),
	playedAt: item.played_at,
	duration: item.duration
});

export async function getNowPlaying(fetch: typeof globalThis.fetch): Promise<NowPlaying | null> {
	const response = await fetch(`${AZURACAST_URL}/api/nowplaying/${station}`).catch(() => null);
	if (!response?.ok) return null;
	const data = await response.json();
	return {
		name: data.station.name,
		description: data.station.description,
		listeners: data.listeners.current,
		live: data.live.is_live ? data.live.streamer_name || 'En directo' : null,
		online: data.is_online,
		current: { ...track(data.now_playing), elapsed: data.now_playing.elapsed },
		history: data.song_history.slice(0, 5).map(track)
	};
}

export function fetchArt(id: string) {
	return fetch(`${AZURACAST_URL}/api/station/${station}/art/${encodeURIComponent(id)}`);
}

export type Track = {
	title: string;
	artist: string;
	album: string;
	art: string;
	playedAt: number;
	duration: number;
};

export type NowPlaying = {
	name: string;
	description: string;
	listeners: number;
	live: string | null;
	online: boolean;
	current: Track & { elapsed: number };
	history: Track[];
};

// The station player, shared by every logged-in page. The (app) layout owns the <audio> element,
// so the music keeps playing while the user moves between pages; the home page shows the full
// player and the layout pops out a small one everywhere else.
import { getContext, setContext } from 'svelte';
import { tintOf } from '#lib/tint.ts';
import type { NowPlaying } from '#lib/types.ts';

const KEY = Symbol('player');

export class Player {
	nowPlaying = $state<NowPlaying | null>(null);
	fetchedAt = $state(0);
	status = $state<'stopped' | 'loading' | 'playing'>('stopped');
	// The slider's position (0–1). Loudness is heard logarithmically, so the element gets its square:
	// with a linear mapping, the top half of the slider would barely sound different.
	volume = $state(1);
	muted = $state(false);
	analyser = $state<AnalyserNode | null>(null);
	tint = $state('hsl(212 70% 60%)');

	current = $derived(this.nowPlaying?.current);

	audio: HTMLAudioElement | undefined;
	#audioContext: AudioContext | null = null;
	// If the connection drops (a deploy, a network blip), rejoin the stream instead of stopping.
	#retries = 0;
	#retryTimer: ReturnType<typeof setTimeout> | undefined;

	/** Takes data loaded by a page, unless what we have is newer. */
	seed(nowPlaying: NowPlaying | null) {
		if (!nowPlaying || Date.now() - this.fetchedAt < 5_000) return;
		this.nowPlaying = nowPlaying;
		this.fetchedAt = Date.now();
	}

	receive = (nowPlaying: NowPlaying) => {
		this.nowPlaying = nowPlaying;
		this.fetchedAt = Date.now();
	};

	refresh = async () => {
		const response = await fetch('/nowplaying').catch(() => null);
		if (response?.status === 401) location.href = '/entrar';
		if (!response?.ok) return;
		this.nowPlaying = await response.json();
		this.fetchedAt = Date.now();
	};

	/** Tracks the cover's colour. Call from a component (it uses $effect). */
	followTint() {
		$effect(() => {
			const art = this.current?.art;
			if (!art) return;
			let cancelled = false;
			tintOf(art).then((colour) => !cancelled && colour && (this.tint = colour));
			return () => (cancelled = true);
		});
	}

	// Muting shows the slider at zero; moving it again unmutes, like most players.
	setVolume = (value: number) => {
		this.volume = value;
		this.muted = false;
	};

	toggleMute = () => {
		this.muted = !this.muted;
		if (!this.muted && this.volume === 0) this.volume = 0.5;
	};

	// Browsers only allow audio processing after a click, so the analyser is built on the first play.
	#connectAnalyser() {
		if (this.#audioContext) return this.#audioContext.resume();
		this.#audioContext = new AudioContext();
		const node = this.#audioContext.createAnalyser();
		node.fftSize = 1024;
		node.smoothingTimeConstant = 0.75;
		this.#audioContext.createMediaElementSource(this.audio!).connect(node).connect(this.#audioContext.destination);
		this.analyser = node;
	}

	#start() {
		// A fresh URL joins the broadcast live instead of resuming a stale buffer.
		this.audio!.src = `/stream?t=${Date.now()}`;
		return this.audio!.play();
	}

	stop = () => {
		this.status = 'stopped';
		clearTimeout(this.#retryTimer);
		if (!this.audio) return;
		this.audio.pause();
		this.audio.removeAttribute('src');
		this.audio.load();
	};

	toggle = () => {
		if (this.status !== 'stopped') return this.stop();
		this.#connectAnalyser();
		this.#retries = 0;
		this.status = 'loading';
		this.#start().catch(() => (this.status = 'stopped'));
	};

	// Handlers for the <audio> element's events.
	onplaying = () => {
		this.status = 'playing';
		this.#retries = 0;
	};

	onwaiting = () => {
		if (this.status !== 'stopped') this.status = 'loading';
	};

	reconnect = () => {
		if (this.status === 'stopped') return;
		if (this.#retries >= 5) return this.stop();
		this.status = 'loading';
		clearTimeout(this.#retryTimer);
		this.#retryTimer = setTimeout(
			() => this.status !== 'stopped' && this.#start().catch(() => {}),
			500 * 2 ** this.#retries++
		);
	};
}

/** Called once by the layout that renders the <audio> element. */
export function createPlayer() {
	return setContext(KEY, new Player());
}

export function usePlayer() {
	return getContext<Player>(KEY);
}

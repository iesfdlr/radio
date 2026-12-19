<script lang="ts">
	import { page } from '$app/state';
	import SiteHeader from '#lib/components/site-header.svelte';
	import MiniPlayer from '#lib/components/mini-player.svelte';
	import { createHeaderSlot } from '#lib/header.svelte.ts';
	import { createPlayer } from '#lib/player.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const slot = createHeaderSlot();
	const player = createPlayer();
	player.followTint();

	const onHome = $derived(page.url.pathname === '/');
	// Pops out once the user leaves the full player with music on; it stays (stopped or not) until
	// closed or until they go back.
	let popped = $state(false);
	$effect(() => {
		if (onHome) popped = false;
		else if (player.status !== 'stopped') popped = true;
	});

	// The now-playing data is only needed on the full player or while something plays. The server
	// pushes every change (a new song, the listener count) as it happens.
	const following = $derived(onHome || popped);
	$effect(() => {
		if (!following) return;
		let source: EventSource;
		let retry: ReturnType<typeof setTimeout> | undefined;
		const open = () => {
			source = new EventSource('/nowplaying/live');
			source.onmessage = (event) => player.receive(JSON.parse(event.data));
			// EventSource rejoins by itself after a dropped connection, but gives up on an error
			// response. Then check why (refresh sends a logged-out user to /entrar) and try again.
			source.onerror = () => {
				if (source.readyState !== EventSource.CLOSED) return;
				retry = setTimeout(() => player.refresh().then(open), 10_000);
			};
		};
		open();
		return () => {
			clearTimeout(retry);
			source.close();
		};
	});

	// Remember the volume between visits. Restoring runs before saving (effects run in order), so
	// the default never overwrites the stored value. Storage can throw in private modes; ignore it.
	$effect(() => {
		try {
			const saved = localStorage.getItem('volume');
			if (saved !== null && Number.isFinite(Number(saved))) player.volume = Math.min(Math.max(Number(saved), 0), 1);
		} catch {}
	});

	$effect(() => {
		try {
			localStorage.setItem('volume', String(player.volume));
		} catch {}
	});

	$effect(() => {
		player.audio!.volume = player.volume ** 2;
		player.audio!.muted = player.muted;
	});

	$effect(() => {
		const current = player.current;
		if (!current || !('mediaSession' in navigator)) return;
		navigator.mediaSession.metadata = new MediaMetadata({
			title: current.title,
			artist: current.artist,
			album: player.nowPlaying!.name,
			artwork: [{ src: current.art }]
		});
	});

	// Leaving the site (logging out, AzuraCast's pages) ends the stream anyway; stop it cleanly.
	$effect(() => player.stop);
</script>

<audio
	bind:this={player.audio}
	onplaying={player.onplaying}
	onwaiting={player.onwaiting}
	onerror={player.reconnect}
	onended={player.reconnect}
></audio>

<!-- The header floats over each page, so a page's own background (the player's cover wash) runs
     behind it. Pages leave room for it with pt-18, and at the bottom for the mini player with
     var(--player-gap). -->
<div class="contents" style:--player-gap={popped && !onHome ? '6.5rem' : '0px'}>
	<SiteHeader email={data.email} items={slot.items} />
	{@render children()}
</div>

{#if popped && !onHome && player.current}
	<MiniPlayer onclose={() => {
		player.stop();
		popped = false;
	}} />
{/if}

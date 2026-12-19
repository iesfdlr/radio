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

	// The now-playing data is only needed on the full player or while something plays.
	const polling = $derived(onHome || popped);
	$effect(() => {
		if (!polling) return;
		if (Date.now() - player.fetchedAt > 15_000) player.refresh();
		const poll = setInterval(player.refresh, 15_000);
		return () => clearInterval(poll);
	});

	// Refresh shortly after the current song should end, so the next title shows up quickly.
	$effect(() => {
		const current = player.current;
		if (!polling || !current) return;
		const left = current.duration - current.elapsed;
		if (left <= 0) return; // AzuraCast is behind; the 15 s poll catches up.
		const timer = setTimeout(player.refresh, Math.max(left * 1000 - (Date.now() - player.fetchedAt), 0) + 2000);
		return () => clearTimeout(timer);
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

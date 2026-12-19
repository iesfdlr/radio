<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Square from '@lucide/svelte/icons/square';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Volume1 from '@lucide/svelte/icons/volume-1';
	import Volume2 from '@lucide/svelte/icons/volume-2';
	import VolumeX from '@lucide/svelte/icons/volume-x';
	import Headphones from '@lucide/svelte/icons/headphones';
	import Visualizer from '#lib/components/visualizer.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { headerItems } from '#lib/header.svelte.ts';
	import { usePlayer } from '#lib/player.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The player lives in the (app) layout, so it keeps playing on other pages.
	const player = usePlayer();
	// svelte-ignore state_referenced_locally
	player.seed(data.nowPlaying);

	const nowPlaying = $derived(player.nowPlaying);
	const current = $derived(player.current);
	const status = $derived(player.status);
	const tint = $derived(player.tint);
	let now = $state(Date.now());
	const elapsed = $derived(
		current ? Math.min(current.duration, current.elapsed + (now - player.fetchedAt) / 1000) : 0
	);

	headerItems(stationStatus);

	$effect(() => {
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(tick);
	});

	const time = (seconds: number) =>
		`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
	const clock = (timestamp: number) =>
		new Date(timestamp * 1000).toLocaleTimeString('es-ES', {
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Europe/Madrid'
		});
</script>

<!-- Shown in the shared header, next to the profile button. -->
{#snippet stationStatus()}
	{#if nowPlaying}
		<div class="enter-follow flex items-center gap-3 font-mono text-[13px]">
			{#if nowPlaying.live}
				<span class="bg-live text-live-foreground rounded-full px-3 py-1.5 font-medium">En directo con {nowPlaying.live}</span>
			{:else if !nowPlaying.online}
				<span class="rounded-full bg-white/8 px-3 py-1.5">Fuera de emisión</span>
			{/if}
			<span class="text-muted-foreground flex items-center gap-1.5" title="Oyentes ahora">
				<Headphones class="size-3.5" />
				{nowPlaying.listeners}
				<span class="sr-only">{nowPlaying.listeners === 1 ? 'oyente' : 'oyentes'}</span>
			</span>
		</div>
	{/if}
{/snippet}

<!-- The player is always dark: the cover's colour washes over it like stage light. -->
<div class="scheme-dark bg-background text-foreground relative isolate min-h-dvh overflow-clip [--slider-fill:var(--tint)]" style:--tint={tint}>
	{#if current}
		{#key current.art}
			<img
				src={current.art}
				alt=""
				aria-hidden="true"
				class="wash pointer-events-none absolute inset-0 -z-30 size-full scale-125 object-cover blur-[120px] saturate-150"
			/>
		{/key}
	{/if}
	<div class="glow pointer-events-none absolute inset-0 -z-20"></div>
	<div class="grain pointer-events-none absolute inset-0 -z-10"></div>

	<div class="mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-4 pt-18 sm:px-8 lg:px-12">

		{#if nowPlaying && current}
			<main class="flex flex-1 flex-col gap-10 pb-6 lg:pb-8">
				<section
					class="grid flex-1 items-center gap-8 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
					aria-labelledby="now"
				>
					<div class="enter-settle mx-auto w-full max-w-[min(100%,26rem)] lg:max-w-none">
						<Visualizer analyser={player.analyser} playing={status === 'playing'} art={current.art} {tint} />
					</div>

					<div class="grid min-w-0 gap-8">
						<div class="grid gap-4">
							<h1 id="now" class="title enter-mask text-balance break-words">
								<span class="enter-rise">{current.title}</span>
							</h1>
							<p class="enter-follow text-xl sm:text-2xl" style="--i: 1">
								{current.artist}{#if current.album}<span class="text-muted-foreground">, {current.album}</span>{/if}
							</p>
						</div>

						<div class="enter-follow grid gap-2.5" style="--i: 2">
							<div class="h-1 overflow-hidden rounded-full bg-white/12">
								<div
									class="h-full rounded-full bg-(--tint) transition-[width,background-color] duration-1000 ease-linear"
									style:width="{(elapsed / current.duration) * 100}%"
								></div>
							</div>
							<div class="text-muted-foreground flex justify-between font-mono text-[13px] tabular-nums">
								<span>{time(elapsed)}</span>
								<span>{time(current.duration)}</span>
							</div>
						</div>

						<div class="enter-follow flex flex-wrap items-center gap-x-6 gap-y-4" style="--i: 3">
							<Button
								onclick={player.toggle}
								size="lg"
								class="h-14 w-full gap-3 bg-(--tint) sm:w-auto sm:min-w-44 px-7 text-lg text-black hover:bg-[color-mix(in_oklab,var(--tint)_84%,white)] [&_svg:not([class*='size-'])]:size-5"
							>
								{#if status === 'stopped'}
									<Play class="fill-current" />
									Escuchar
								{:else if status === 'loading'}
									<LoaderCircle class="animate-spin" />
									Conectando
								{:else}
									<Square class="fill-current" />
									Parar
								{/if}
							</Button>
							<div class="flex w-full max-w-56 items-center gap-2 sm:w-auto sm:flex-1">
								<Button
									variant="ghost"
									size="icon-lg"
									class="size-11 hover:bg-white/10"
									onclick={player.toggleMute}
									aria-label={player.muted ? 'Activar sonido' : 'Silenciar'}
								>
									{#if player.muted || player.volume === 0}<VolumeX />{:else if player.volume < 0.5}<Volume1 />{:else}<Volume2 />{/if}
								</Button>
								<!-- h-11 makes the whole row grabbable, not just the 6 px track. -->
								<Slider
									type="single"
									bind:value={() => (player.muted ? 0 : player.volume), player.setVolume}
									max={1}
									step={0.01}
									class="h-11 cursor-pointer"
									aria-label="Volumen"
								/>
							</div>
						</div>

					</div>
				</section>

				{#if nowPlaying.history.length}
					<section class="grid gap-3 border-t border-white/10 pt-4" aria-labelledby="history">
						<h2 id="history" class="text-muted-foreground text-[13px] font-medium tracking-normal">Antes ha sonado</h2>
						<ol class="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-5">
							{#each nowPlaying.history as track (track.playedAt)}
								<li class="flex min-w-0 items-center gap-3">
									<img
										src={track.art}
										alt=""
										loading="lazy"
										class="size-10 shrink-0 rounded-md bg-white/5 object-cover ring-1 ring-white/10"
									/>
									<div class="grid min-w-0 flex-1 text-sm leading-snug">
										<span class="truncate font-medium">{track.title}</span>
										<span class="text-muted-foreground truncate">{track.artist}</span>
									</div>
									<time class="text-muted-foreground font-mono text-[13px] tabular-nums lg:hidden">{clock(track.playedAt)}</time>
								</li>
							{/each}
						</ol>
					</section>
				{/if}
			</main>
		{:else}
			<main class="flex flex-1 items-center justify-center py-16">
				<Card.Root class="w-full max-w-md">
					<Card.Header>
						<h1 class="text-3xl">La radio no responde</h1>
						<Card.Description>Puede que el servidor se esté reiniciando. Prueba de nuevo en unos minutos.</Card.Description>
					</Card.Header>
					<Card.Footer>
						<Button variant="secondary" size="lg" onclick={player.refresh}>Reintentar</Button>
					</Card.Footer>
				</Card.Root>
			</main>
		{/if}
	</div>
</div>

<style>
	.title {
		font-size: clamp(3rem, 1.2rem + 6vw, 7.5rem);
		line-height: 0.95;
		letter-spacing: -0.05em;
	}
	.wash {
		opacity: 0.55;
		animation: wash-in 1.2s var(--ease-enter) both;
	}
	@keyframes wash-in {
		from {
			opacity: 0;
		}
	}
	/* Darkens the wash toward the edges and the bottom, so the words always sit on a calm ground. */
	.glow {
		background:
			radial-gradient(60% 55% at 28% 38%, color-mix(in oklab, var(--tint) 28%, transparent), transparent 70%),
			linear-gradient(to bottom, rgb(18 18 18 / 0.35), rgb(18 18 18 / 0.75) 60%, rgb(18 18 18 / 0.95));
		transition: background 1s linear;
	}
	@media (prefers-reduced-motion: reduce) {
		.wash {
			animation: none;
		}
	}
</style>

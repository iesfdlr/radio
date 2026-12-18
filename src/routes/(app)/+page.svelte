<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Square from '@lucide/svelte/icons/square';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Volume1 from '@lucide/svelte/icons/volume-1';
	import Volume2 from '@lucide/svelte/icons/volume-2';
	import VolumeX from '@lucide/svelte/icons/volume-x';
	import Headphones from '@lucide/svelte/icons/headphones';
	import LogOut from '@lucide/svelte/icons/log-out';
	import UserRound from '@lucide/svelte/icons/user-round';
	import Brand from '#lib/components/brand.svelte';
	import Visualizer from '#lib/components/visualizer.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { tintOf } from '#lib/tint.ts';
	import type { NowPlaying } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let nowPlaying = $state<NowPlaying | null>(data.nowPlaying);
	let fetchedAt = $state(Date.now());
	let now = $state(Date.now());
	let audio: HTMLAudioElement;
	let logoutForm = $state<HTMLFormElement>();
	let status = $state<'stopped' | 'loading' | 'playing'>('stopped');
	// The slider's position (0–1). Loudness is heard logarithmically, so the element gets its square:
	// with a linear mapping, the top half of the slider would barely sound different.
	let volume = $state(1);
	let muted = $state(false);
	let analyser = $state<AnalyserNode | null>(null);
	let audioContext: AudioContext | null = null;
	let tint = $state('hsl(212 70% 60%)');

	const current = $derived(nowPlaying?.current);
	const elapsed = $derived(
		current ? Math.min(current.duration, current.elapsed + (now - fetchedAt) / 1000) : 0
	);
	const initial = $derived(data.email[0]?.toUpperCase() ?? '?');

	async function refresh() {
		const response = await fetch('/nowplaying').catch(() => null);
		if (response?.status === 401) location.href = '/entrar';
		if (!response?.ok) return;
		nowPlaying = await response.json();
		fetchedAt = Date.now();
	}

	$effect(() => {
		const poll = setInterval(refresh, 15_000);
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => {
			clearInterval(poll);
			clearInterval(tick);
		};
	});

	// Refresh shortly after the current song should end, so the next title shows up quickly.
	$effect(() => {
		if (!current) return;
		const left = current.duration - current.elapsed;
		if (left <= 0) return; // AzuraCast is behind; the 15 s poll catches up.
		const timer = setTimeout(refresh, Math.max(left * 1000 - (Date.now() - fetchedAt), 0) + 2000);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		const art = current?.art;
		if (!art) return;
		let cancelled = false;
		tintOf(art).then((colour) => !cancelled && colour && (tint = colour));
		return () => (cancelled = true);
	});

	// Remember the volume between visits. Restoring runs before saving (effects run in order), so
	// the default never overwrites the stored value. Storage can throw in private modes; ignore it.
	$effect(() => {
		try {
			const saved = localStorage.getItem('volume');
			if (saved !== null && Number.isFinite(Number(saved))) volume = Math.min(Math.max(Number(saved), 0), 1);
		} catch {}
	});

	$effect(() => {
		try {
			localStorage.setItem('volume', String(volume));
		} catch {}
	});

	$effect(() => {
		audio.volume = volume ** 2;
		audio.muted = muted;
	});

	// Muting shows the slider at zero; moving it again unmutes, like most players.
	function setVolume(value: number) {
		volume = value;
		muted = false;
	}

	function toggleMute() {
		muted = !muted;
		if (!muted && volume === 0) volume = 0.5;
	}

	$effect(() => {
		if (!current || !('mediaSession' in navigator)) return;
		navigator.mediaSession.metadata = new MediaMetadata({
			title: current.title,
			artist: current.artist,
			album: nowPlaying!.name,
			artwork: [{ src: current.art }]
		});
	});

	// Browsers only allow audio processing after a click, so the analyser is built on the first play.
	function connectAnalyser() {
		if (audioContext) return audioContext.resume();
		audioContext = new AudioContext();
		const node = audioContext.createAnalyser();
		node.fftSize = 1024;
		node.smoothingTimeConstant = 0.75;
		audioContext.createMediaElementSource(audio).connect(node).connect(audioContext.destination);
		analyser = node;
	}

	// If the connection drops (a deploy, a network blip), rejoin the stream instead of stopping.
	let retries = 0;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;

	function start() {
		// A fresh URL joins the broadcast live instead of resuming a stale buffer.
		audio.src = `/stream?t=${Date.now()}`;
		return audio.play();
	}

	function stop() {
		status = 'stopped';
		clearTimeout(retryTimer);
		audio.pause();
		audio.removeAttribute('src');
		audio.load();
	}

	function reconnect() {
		if (status === 'stopped') return;
		if (retries >= 5) return stop();
		status = 'loading';
		clearTimeout(retryTimer);
		retryTimer = setTimeout(() => status !== 'stopped' && start().catch(() => {}), 500 * 2 ** retries++);
	}

	function toggle() {
		if (status === 'stopped') {
			connectAnalyser();
			retries = 0;
			status = 'loading';
			start().catch(() => (status = 'stopped'));
		} else {
			stop();
		}
	}

	const time = (seconds: number) =>
		`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
	const clock = (timestamp: number) =>
		new Date(timestamp * 1000).toLocaleTimeString('es-ES', {
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Europe/Madrid'
		});
</script>

<audio
	bind:this={audio}
	onplaying={() => {
		status = 'playing';
		retries = 0;
	}}
	onwaiting={() => status !== 'stopped' && (status = 'loading')}
	onerror={reconnect}
	onended={reconnect}
></audio>

<form method="POST" action="/entrar?/logout" bind:this={logoutForm} hidden></form>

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

	<div class="mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-4 sm:px-8 lg:px-12">
		<header class="flex h-18 items-center justify-between gap-4">
			<Brand />
			{#if nowPlaying}
				<div class="enter-follow ml-auto flex items-center gap-3 font-mono text-[13px]">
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
			<DropdownMenu.Root>
				<DropdownMenu.Trigger class="rounded-full">
					<Avatar.Root class="size-11">
						<Avatar.Fallback class="bg-white/10 font-medium">{initial}</Avatar.Fallback>
					</Avatar.Root>
					<span class="sr-only">Cuenta</span>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-64">
					<DropdownMenu.Label class="text-muted-foreground truncate font-normal">{data.email}</DropdownMenu.Label>
					<DropdownMenu.Separator />
					<DropdownMenu.Item>
						{#snippet child({ props })}
							<a href="/cuenta" {...props}>
								<UserRound />
								Contraseña y passkeys
							</a>
						{/snippet}
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => logoutForm?.requestSubmit()}>
						<LogOut />
						Cerrar sesión
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</header>

		{#if nowPlaying && current}
			<main class="flex flex-1 flex-col gap-10 pb-6 lg:pb-8">
				<section
					class="grid flex-1 items-center gap-8 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
					aria-labelledby="now"
				>
					<div class="enter-settle mx-auto w-full max-w-[min(100%,26rem)] lg:max-w-none">
						<Visualizer {analyser} playing={status === 'playing'} art={current.art} {tint} />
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
								onclick={toggle}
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
									onclick={toggleMute}
									aria-label={muted ? 'Activar sonido' : 'Silenciar'}
								>
									{#if muted || volume === 0}<VolumeX />{:else if volume < 0.5}<Volume1 />{:else}<Volume2 />{/if}
								</Button>
								<!-- h-11 makes the whole row grabbable, not just the 6 px track. -->
								<Slider
									type="single"
									bind:value={() => (muted ? 0 : volume), setVolume}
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
						<Button variant="secondary" size="lg" onclick={refresh}>Reintentar</Button>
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

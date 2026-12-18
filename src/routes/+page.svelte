<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Square from '@lucide/svelte/icons/square';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Volume2 from '@lucide/svelte/icons/volume-2';
	import VolumeX from '@lucide/svelte/icons/volume-x';
	import Headphones from '@lucide/svelte/icons/headphones';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Brand from '#lib/components/brand.svelte';
	import Visualizer from '#lib/components/visualizer.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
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
	bind:volume
	bind:muted
	onplaying={() => {
		status = 'playing';
		retries = 0;
	}}
	onwaiting={() => status !== 'stopped' && (status = 'loading')}
	onerror={reconnect}
	onended={reconnect}
></audio>

<form method="POST" action="/entrar?/logout" bind:this={logoutForm} hidden></form>

<div class="relative isolate min-h-dvh overflow-hidden" style:--tint={tint}>
	{#if current}
		<!-- The cover, blurred, washes the page in the colours of whatever is playing. -->
		<img
			src={current.art}
			alt=""
			aria-hidden="true"
			class="pointer-events-none absolute inset-0 -z-20 size-full scale-125 object-cover opacity-30 blur-[100px] saturate-150 dark:opacity-35"
		/>
		<div class="to-background absolute inset-0 -z-10 bg-linear-to-b from-transparent via-background/40"></div>
	{/if}

	<div class="mx-auto grid w-full max-w-6xl gap-10 px-5 py-5 sm:px-8 sm:py-8">
		<header class="flex items-center justify-between">
			<Brand />
			<DropdownMenu.Root>
				<DropdownMenu.Trigger class="focus-visible:ring-ring/40 rounded-full outline-none focus-visible:ring-3">
					<Avatar.Root class="size-9">
						<Avatar.Fallback class="bg-background/60 font-medium backdrop-blur">{initial}</Avatar.Fallback>
					</Avatar.Root>
					<span class="sr-only">Cuenta</span>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-64">
					<DropdownMenu.Label class="text-muted-foreground truncate font-normal">{data.email}</DropdownMenu.Label>
					<DropdownMenu.Separator />
					<DropdownMenu.Item onSelect={() => logoutForm?.requestSubmit()}>
						<LogOut />
						Cerrar sesión
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</header>

		{#if nowPlaying && current}
			<section class="grid items-center gap-6 md:grid-cols-[minmax(0,30rem)_1fr] md:gap-14">
				<div class="mx-auto w-full max-w-md md:max-w-none">
					<Visualizer {analyser} playing={status === 'playing'} art={current.art} {tint} />
				</div>

				<div class="grid gap-6">
					<div class="flex flex-wrap gap-2">
						{#if nowPlaying.live}
							<Badge class="bg-live text-live-foreground">En directo con {nowPlaying.live}</Badge>
						{:else if !nowPlaying.online}
							<Badge variant="secondary">Fuera de emisión</Badge>
						{/if}
						<Badge variant="secondary" class="bg-background/60 backdrop-blur">
							<Headphones />
							{nowPlaying.listeners}
							{nowPlaying.listeners === 1 ? 'oyente' : 'oyentes'}
						</Badge>
					</div>

					<div class="grid gap-3">
						<h1 class="text-4xl leading-[1.02] font-bold tracking-tight text-balance sm:text-6xl">{current.title}</h1>
						<p class="text-muted-foreground text-lg sm:text-xl">
							{current.artist}{#if current.album}<span class="text-muted-foreground/70">, {current.album}</span>{/if}
						</p>
					</div>

					<div class="grid gap-2">
						<div class="bg-foreground/10 h-1.5 overflow-hidden rounded-full">
							<div
								class="h-full rounded-full bg-(--tint) transition-[width,background-color] duration-1000 ease-linear"
								style:width="{(elapsed / current.duration) * 100}%"
							></div>
						</div>
						<div class="text-muted-foreground flex justify-between text-xs">
							<span>{time(elapsed)}</span>
							<span>{time(current.duration)}</span>
						</div>
					</div>

					<div class="flex items-center gap-5">
						<Button
							onclick={toggle}
							class="size-16 rounded-full bg-(--tint) text-black shadow-xl shadow-(color:--tint)/40 hover:bg-(--tint) hover:brightness-110 [&_svg:not([class*='size-'])]:size-6"
							aria-label={status === 'stopped' ? 'Escuchar' : 'Parar'}
						>
							{#if status === 'stopped'}
								<Play class="fill-current" />
							{:else if status === 'loading'}
								<LoaderCircle class="animate-spin" />
							{:else}
								<Square class="fill-current" />
							{/if}
						</Button>
						<div class="flex max-w-56 flex-1 items-center gap-3">
							<Button
								variant="ghost"
								size="icon-sm"
								onclick={() => (muted = !muted)}
								aria-label={muted ? 'Activar sonido' : 'Silenciar'}
							>
								{#if muted || volume === 0}<VolumeX />{:else}<Volume2 />{/if}
							</Button>
							<Slider type="single" bind:value={volume} max={1} step={0.01} aria-label="Volumen" />
						</div>
					</div>
				</div>
			</section>

			{#if nowPlaying.history.length}
				<section class="grid gap-3">
					<h2 class="text-lg font-semibold">Antes ha sonado</h2>
					<ol class="-mx-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
						{#each nowPlaying.history as track (track.playedAt)}
							<li class="hover:bg-background/50 flex items-center gap-3 rounded-2xl p-2 transition-colors">
								<img src={track.art} alt="" loading="lazy" class="bg-muted size-12 shrink-0 rounded-xl object-cover" />
								<div class="grid min-w-0 flex-1">
									<span class="truncate font-medium">{track.title}</span>
									<span class="text-muted-foreground truncate text-sm">{track.artist}</span>
								</div>
								<time class="text-muted-foreground pr-1 text-sm">{clock(track.playedAt)}</time>
							</li>
						{/each}
					</ol>
				</section>
			{/if}
		{:else}
			<Card.Root class="mx-auto w-full max-w-md">
				<Card.Header>
					<Card.Title>La radio no responde</Card.Title>
					<Card.Description>Puede que el servidor se esté reiniciando. Prueba de nuevo en unos minutos.</Card.Description>
				</Card.Header>
				<Card.Footer>
					<Button variant="secondary" onclick={refresh}>Reintentar</Button>
				</Card.Footer>
			</Card.Root>
		{/if}
	</div>
</div>

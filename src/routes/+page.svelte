<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Square from '@lucide/svelte/icons/square';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Volume2 from '@lucide/svelte/icons/volume-2';
	import VolumeX from '@lucide/svelte/icons/volume-x';
	import Headphones from '@lucide/svelte/icons/headphones';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Brand from '#lib/components/brand.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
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
		if (!current || !('mediaSession' in navigator)) return;
		navigator.mediaSession.metadata = new MediaMetadata({
			title: current.title,
			artist: current.artist,
			album: nowPlaying!.name,
			artwork: [{ src: current.art }]
		});
	});

	function toggle() {
		if (status === 'stopped') {
			// A fresh URL joins the broadcast live instead of resuming a stale buffer.
			audio.src = `/stream?t=${Date.now()}`;
			status = 'loading';
			audio.play().catch(() => (status = 'stopped'));
		} else {
			audio.pause();
			audio.removeAttribute('src');
			audio.load();
			status = 'stopped';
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
	onplaying={() => (status = 'playing')}
	onwaiting={() => status !== 'stopped' && (status = 'loading')}
	onerror={() => status !== 'stopped' && (status = 'stopped')}
></audio>

<form method="POST" action="/entrar?/logout" bind:this={logoutForm} hidden></form>

<div class="relative isolate min-h-dvh overflow-hidden">
	{#if current}
		<!-- The cover, blurred, tints the page with the colours of whatever is playing. -->
		<img
			src={current.art}
			alt=""
			aria-hidden="true"
			class="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[36rem] w-full scale-110 object-cover opacity-25 blur-3xl dark:opacity-20"
		/>
		<div class="from-background/0 to-background absolute inset-x-0 top-0 -z-10 h-[36rem] bg-linear-to-b"></div>
	{/if}

	<div class="mx-auto grid w-full max-w-5xl gap-10 px-5 py-5 sm:px-8 sm:py-8">
		<header class="flex items-center justify-between">
			<Brand />
			<DropdownMenu.Root>
				<DropdownMenu.Trigger class="focus-visible:ring-ring/40 rounded-full outline-none focus-visible:ring-3">
					<Avatar.Root class="size-9">
						<Avatar.Fallback class="bg-secondary text-secondary-foreground font-medium">{initial}</Avatar.Fallback>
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
			<section class="grid items-center gap-8 md:grid-cols-[minmax(0,20rem)_1fr] md:gap-12">
				<img
					src={current.art}
					alt="Portada de {current.album || current.title}"
					class="bg-muted ring-foreground/5 mx-auto aspect-square w-full max-w-80 rounded-3xl object-cover shadow-2xl shadow-black/20 ring-1"
				/>

				<div class="grid gap-6">
					<div class="flex flex-wrap gap-2">
						{#if nowPlaying.live}
							<Badge class="bg-live text-live-foreground">En directo con {nowPlaying.live}</Badge>
						{:else if !nowPlaying.online}
							<Badge variant="secondary">Fuera de emisión</Badge>
						{/if}
						<Badge variant="secondary">
							<Headphones />
							{nowPlaying.listeners}
							{nowPlaying.listeners === 1 ? 'oyente' : 'oyentes'}
						</Badge>
					</div>

					<div class="grid gap-2">
						<h1 class="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">{current.title}</h1>
						<p class="text-muted-foreground text-lg">
							{current.artist}{#if current.album}<span class="text-muted-foreground/70">, {current.album}</span>{/if}
						</p>
					</div>

					<div class="grid gap-2">
						<div class="bg-muted h-1.5 overflow-hidden rounded-full">
							<div
								class="bg-primary h-full rounded-full transition-[width] duration-1000 ease-linear"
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
							class="size-16 rounded-full shadow-lg shadow-primary/25 [&_svg:not([class*='size-'])]:size-6"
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
				<Card.Root>
					<Card.Header>
						<Card.Title>Antes ha sonado</Card.Title>
					</Card.Header>
					<Card.Content>
						<ol class="-mx-2 grid">
							{#each nowPlaying.history as track (track.playedAt)}
								<li class="hover:bg-muted/60 flex items-center gap-4 rounded-xl px-2 py-2.5">
									<img src={track.art} alt="" loading="lazy" class="bg-muted size-11 shrink-0 rounded-lg object-cover" />
									<div class="grid min-w-0 flex-1">
										<span class="truncate font-medium">{track.title}</span>
										<span class="text-muted-foreground truncate text-sm">{track.artist}</span>
									</div>
									<time class="text-muted-foreground text-sm">{clock(track.playedAt)}</time>
								</li>
							{/each}
						</ol>
					</Card.Content>
				</Card.Root>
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

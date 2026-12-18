<script lang="ts">
	import type { NowPlaying } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let nowPlaying = $state<NowPlaying | null>(data.nowPlaying);
	let fetchedAt = $state(Date.now());
	let now = $state(Date.now());
	let audio: HTMLAudioElement;
	let status = $state<'stopped' | 'loading' | 'playing'>('stopped');
	let volume = $state(1);

	const current = $derived(nowPlaying?.current);
	const elapsed = $derived(
		current ? Math.min(current.duration, current.elapsed + (now - fetchedAt) / 1000) : 0
	);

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
	onplaying={() => (status = 'playing')}
	onwaiting={() => status !== 'stopped' && (status = 'loading')}
	onerror={() => status !== 'stopped' && (status = 'stopped')}
></audio>

<main>
	<header>
		<div class="wordmark">Radio FDLR</div>
		<form method="POST" action="/entrar?/logout">
			<span class="email">{data.email}</span>
			<button class="logout">Salir</button>
		</form>
	</header>

	{#if nowPlaying && current}
		<section class="player">
			<div class="cover" class:spinning={status === 'playing'}>
				<img src={current.art} alt="" />
			</div>

			<div class="info">
				<div class="tags">
					{#if nowPlaying.live}
						<span class="tag live">● En directo · {nowPlaying.live}</span>
					{:else}
						<span class="tag">{nowPlaying.online ? 'En emisión' : 'Fuera de antena'}</span>
					{/if}
					<span class="tag quiet">{nowPlaying.listeners} {nowPlaying.listeners === 1 ? 'oyente' : 'oyentes'}</span>
				</div>
				<h1>{current.title}</h1>
				<p class="artist">{current.artist}</p>

				<div class="progress">
					<div class="bar"><div style:width="{(elapsed / current.duration) * 100}%"></div></div>
					<div class="times"><span>{time(elapsed)}</span><span>{time(current.duration)}</span></div>
				</div>

				<div class="controls">
					<button class="play" onclick={toggle} aria-label={status === 'stopped' ? 'Escuchar' : 'Parar'}>
						{#if status === 'stopped'}
							<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" /></svg>
						{:else if status === 'loading'}
							<span class="loader"></span>
						{:else}
							<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="1.5" /></svg>
						{/if}
					</button>
					<label class="volume">
						<span class="sr">Volumen</span>
						<input type="range" min="0" max="1" step="0.01" bind:value={volume} />
					</label>
				</div>
			</div>
		</section>

		{#if nowPlaying.history.length}
			<section class="history">
				<h2>Ha sonado</h2>
				<ol>
					{#each nowPlaying.history as track (track.playedAt)}
						<li>
							<img src={track.art} alt="" loading="lazy" />
							<div>
								<strong>{track.title}</strong>
								<span>{track.artist}</span>
							</div>
							<time>{clock(track.playedAt)}</time>
						</li>
					{/each}
				</ol>
			</section>
		{/if}
	{:else}
		<section class="offline">
			<h1>La radio no responde ahora mismo.</h1>
			<p>Vuelve a intentarlo en unos minutos.</p>
		</section>
	{/if}
</main>

<style>
	main {
		max-width: 60rem;
		margin: 0 auto;
		padding: 1.5rem;
		display: grid;
		gap: 3rem;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
	}
	header form {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
	}
	.email {
		color: var(--muted);
		font-size: 0.85rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.logout {
		background: var(--panel);
		border: 1px solid var(--line);
		border-radius: 999px;
		padding: 0.4rem 0.9rem;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.player {
		display: grid;
		grid-template-columns: minmax(0, 22rem) 1fr;
		gap: 3rem;
		align-items: center;
	}
	.cover {
		aspect-ratio: 1;
		border-radius: 1.5rem;
		overflow: hidden;
		background: var(--panel);
		box-shadow:
			0 30px 80px -20px #000,
			0 0 0 1px var(--line);
		transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.cover.spinning {
		transform: rotate(-2deg) scale(1.02);
	}
	.cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 1.25rem;
	}
	.tag {
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		padding: 0.35rem 0.7rem;
		border-radius: 999px;
		background: #ff6b3526;
		color: var(--accent);
	}
	.tag.live {
		background: #ff3b3b26;
		color: var(--live);
	}
	.tag.quiet {
		background: var(--panel);
		color: var(--muted);
	}
	h1 {
		font-size: clamp(2rem, 5vw, 3.4rem);
		line-height: 1;
		letter-spacing: -0.04em;
		font-weight: 800;
		margin: 0;
		text-wrap: balance;
	}
	.artist {
		font-size: 1.25rem;
		color: var(--muted);
		margin: 0.6rem 0 2rem;
	}
	.bar {
		height: 4px;
		border-radius: 2px;
		background: var(--line);
		overflow: hidden;
	}
	.bar div {
		height: 100%;
		background: var(--paper);
		transition: width 1s linear;
	}
	.times {
		display: flex;
		justify-content: space-between;
		font-size: 0.8rem;
		color: var(--muted);
		margin-top: 0.5rem;
		font-variant-numeric: tabular-nums;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 1.5rem;
		margin-top: 1.75rem;
	}
	.play {
		width: 4.5rem;
		height: 4.5rem;
		flex: none;
		border: 0;
		border-radius: 50%;
		background: var(--accent);
		display: grid;
		place-items: center;
		cursor: pointer;
		box-shadow: 0 12px 30px -8px #ff6b3599;
		transition: transform 0.1s;
	}
	.play:active {
		transform: scale(0.94);
	}
	.play svg {
		width: 1.9rem;
		fill: var(--accent-ink);
	}
	.loader {
		width: 1.6rem;
		height: 1.6rem;
		border: 3px solid #1a0b0344;
		border-top-color: var(--accent-ink);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.volume {
		flex: 1;
		max-width: 12rem;
	}
	.volume input {
		width: 100%;
		accent-color: var(--paper);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	h2 {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.12em;
		color: var(--muted);
		margin: 0 0 1rem;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.25rem;
	}
	li {
		display: grid;
		grid-template-columns: 3rem 1fr auto;
		gap: 1rem;
		align-items: center;
		padding: 0.6rem;
		border-radius: 0.9rem;
	}
	li:hover {
		background: var(--panel);
	}
	li img {
		width: 3rem;
		height: 3rem;
		border-radius: 0.5rem;
		object-fit: cover;
		background: var(--panel);
	}
	li div {
		display: grid;
		min-width: 0;
	}
	li strong,
	li span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	li span,
	time {
		color: var(--muted);
		font-size: 0.9rem;
	}
	time {
		font-variant-numeric: tabular-nums;
	}
	.offline {
		padding: 4rem 0;
	}
	.offline p {
		color: var(--muted);
	}
	@media (max-width: 720px) {
		main {
			gap: 2.25rem;
		}
		.player {
			grid-template-columns: 1fr;
			gap: 1.75rem;
		}
		.cover {
			max-width: 22rem;
			width: 100%;
			margin: 0 auto;
		}
		.email {
			display: none;
		}
	}
</style>

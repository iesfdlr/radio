<script lang="ts">
	// The player popped out of the home page: it floats in a corner of every other page so the
	// station keeps playing while the user looks around. The cover leads back to the full player.
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Play from '@lucide/svelte/icons/play';
	import Square from '@lucide/svelte/icons/square';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '#lib/components/ui/button/index.js';
	import { usePlayer } from '#lib/player.svelte.ts';

	let { onclose }: { onclose: () => void } = $props();
	const player = usePlayer();
	const current = $derived(player.current!);
	const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<aside
	aria-label="Reproductor"
	transition:fly={{ y: 24, duration: reduceMotion ? 0 : 320, easing: cubicOut }}
	class="scheme-dark text-foreground fixed inset-x-3 bottom-3 z-20 flex items-center gap-3 overflow-hidden rounded-2xl bg-[color-mix(in_oklab,var(--tint)_14%,#1b1b1b)]/90 p-2 pr-3 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
	style:--tint={player.tint}
>
	<a href="/" class="group relative shrink-0 rounded-xl" aria-label="Abrir el reproductor">
		<img
			src={current.art}
			alt=""
			class="size-14 rounded-xl bg-white/5 object-cover ring-1 ring-white/10 transition-opacity group-hover:opacity-80"
		/>
		{#if player.status === 'playing'}
			<span class="bars absolute right-1.5 bottom-1.5 flex h-3 items-end gap-0.5" aria-hidden="true">
				<span></span><span></span><span></span>
			</span>
		{/if}
	</a>

	<a href="/" class="grid min-w-0 flex-1 leading-snug">
		<span class="truncate font-medium">{current.title}</span>
		<span class="text-muted-foreground truncate text-sm">
			{#if player.nowPlaying?.live}En directo con {player.nowPlaying.live}{:else}{current.artist}{/if}
		</span>
	</a>

	<Button
		onclick={player.toggle}
		size="icon-lg"
		class="size-11 shrink-0 rounded-full bg-(--tint) text-black hover:bg-[color-mix(in_oklab,var(--tint)_84%,white)]"
		aria-label={player.status === 'stopped' ? 'Escuchar' : player.status === 'loading' ? 'Conectando' : 'Parar'}
	>
		{#if player.status === 'stopped'}
			<Play class="fill-current" />
		{:else if player.status === 'loading'}
			<LoaderCircle class="animate-spin" />
		{:else}
			<Square class="fill-current" />
		{/if}
	</Button>
	<Button variant="ghost" size="icon" class="text-muted-foreground -mr-1 shrink-0 rounded-full hover:bg-white/10" onclick={onclose} aria-label="Cerrar el reproductor">
		<X />
	</Button>
</aside>

<style>
	/* A small equaliser on the cover while sound is coming out. */
	.bars span {
		width: 3px;
		border-radius: 1px;
		background: white;
		box-shadow: 0 0 4px rgb(0 0 0 / 0.5);
		animation: bounce 900ms ease-in-out infinite alternate;
	}
	.bars span:nth-child(2) {
		animation-delay: -300ms;
	}
	.bars span:nth-child(3) {
		animation-delay: -600ms;
	}
	@keyframes bounce {
		from {
			height: 25%;
		}
		to {
			height: 100%;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bars span {
			animation: none;
			height: 60%;
		}
	}
</style>

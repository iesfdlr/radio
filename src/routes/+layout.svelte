<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="theme-color" content="#12100e" />
	<title>Radio FDLR</title>
</svelte:head>

{@render children()}

<style>
	:global(*) {
		box-sizing: border-box;
	}
	:global(:root) {
		--ink: #12100e;
		--panel: #1c1916;
		--line: #2e2924;
		--paper: #f4ede2;
		--muted: #a89c8c;
		--accent: #ff6b35;
		--accent-ink: #1a0b03;
		--live: #ff3b3b;
		color-scheme: dark;
		font-family:
			'Inter Tight', 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
		background: var(--ink);
		color: var(--paper);
	}
	:global(body) {
		margin: 0;
		min-height: 100dvh;
		background:
			radial-gradient(60rem 40rem at 85% -10%, #ff6b3524, transparent 60%),
			radial-gradient(50rem 30rem at -10% 110%, #f4b40014, transparent 60%),
			var(--ink);
	}
	:global(button),
	:global(input) {
		font: inherit;
		color: inherit;
	}
	:global(.wordmark) {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		font-size: 0.8rem;
	}
	:global(.wordmark::before) {
		content: '';
		width: 0.65rem;
		height: 0.65rem;
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 0 4px #ff6b3533;
	}
</style>

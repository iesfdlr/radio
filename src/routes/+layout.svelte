<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="theme-color" content="#f5f7fa" media="(prefers-color-scheme: light)" />
	<meta name="theme-color" content="#0f1a2b" media="(prefers-color-scheme: dark)" />
	<title>Radio FDLR</title>
</svelte:head>

{@render children()}

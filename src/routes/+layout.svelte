<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
	<meta name="theme-color" content="#232323" media="(prefers-color-scheme: dark)" />
	<title>Radio FDLR: la radio del IES Fernando de los Ríos</title>
	<meta name="description" content="Escucha en directo Radio IES Fernando de los Ríos con tu correo del instituto." />
</svelte:head>

{@render children()}

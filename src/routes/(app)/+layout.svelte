<script lang="ts">
	import SiteHeader from '#lib/components/site-header.svelte';
	import { createHeaderSlot } from '#lib/header.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const slot = createHeaderSlot();
</script>

<!-- The header floats over each page, so a page's own background (the player's cover wash) runs
     behind it. Pages leave room for it with pt-18. -->
<SiteHeader email={data.email} items={slot.items} />
{@render children()}

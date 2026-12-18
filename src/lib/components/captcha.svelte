<!-- Cap's widget (https://capjs.js.org). Inside a form it adds the hidden "cap-token" field the
     server verifies. Everything it loads comes from this site: the script is bundled, the solver's
     WASM files are served by Vite, and its API calls go through /cap/ to the Cap server. -->
<script lang="ts">
	import capWasm from '@cap.js/wasm/browser/cap_wasm_bg.wasm?url';
	import hashwxWasm from '@cap.js/wasm/browser/hashwx.wasm?url';

	let { siteKey, solved = $bindable(false) }: { siteKey: string; solved?: boolean } = $props();
	let ready = $state(false);

	$effect(() => {
		// Must be set before the widget script runs.
		window.CAP_CUSTOM_WASM_URL = new URL(capWasm, location.href).href;
		window.CAP_CUSTOM_HASHWX_URL = new URL(hashwxWasm, location.href).href;
		import('cap-widget').then(() => (ready = true));
	});
</script>

<div class="captcha min-h-14">
	{#if ready}
		<cap-widget
			data-cap-api-endpoint="/cap/{siteKey}/"
			data-cap-theme="dark"
			data-cap-lang="es"
			data-cap-i18n-initial-state="Soy una persona"
			onsolve={() => (solved = true)}
			onreset={() => (solved = false)}
			onerror={() => (solved = false)}
		></cap-widget>
	{/if}
</div>

<style>
	.captcha :global(cap-widget) {
		--cap-widget-width: 100%;
		--cap-widget-height: 3.5rem;
		--cap-background: color-mix(in oklab, white 4%, transparent);
		--cap-border-color: var(--input);
		--cap-border-radius: var(--radius-2xl, 1rem);
		--cap-color: var(--foreground);
		--cap-checkbox-background: color-mix(in oklab, white 6%, transparent);
		--cap-checkbox-border: 1px solid var(--input);
		--cap-checkbox-border-radius: 0.5rem;
		--cap-spinner-color: var(--primary);
		--cap-spinner-background-color: color-mix(in oklab, white 12%, transparent);
		--cap-focus-ring: var(--ring);
		--cap-font-size: 0.9375rem;
		display: block;
	}
</style>

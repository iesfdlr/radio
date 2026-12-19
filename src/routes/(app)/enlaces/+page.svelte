<script lang="ts">
	import { enhance } from '$app/forms';
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import Link from '@lucide/svelte/icons/link';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let saving = $state(false);
	let copied = $state(false);

	const submit = () => {
		saving = true;
		copied = false;
		return async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => {
			await update();
			saving = false;
		};
	};

	async function copy(text: string) {
		await navigator.clipboard.writeText(text).catch(() => {});
		copied = true;
	}

	const date = (value: Date) =>
		value.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });

	function duration(seconds: number) {
		const hours = Math.floor(seconds / 3600);
		const minutes = Math.floor((seconds % 3600) / 60);
		if (hours) return `${hours} h ${minutes} min`;
		return `${minutes} min`;
	}
</script>

<svelte:head>
	<title>Enlaces de escucha · Radio FDLR</title>
</svelte:head>

<div class="scheme-dark bg-background text-foreground relative isolate min-h-dvh overflow-clip">
<div class="stage pointer-events-none absolute inset-0 -z-20"></div>
<div class="grain pointer-events-none absolute inset-0 -z-10"></div>
<div class="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-18 sm:px-6">

	<main class="grid gap-6 pt-8 pb-[calc(2rem+var(--player-gap,0px))]">
		<div class="grid gap-2">
			<h1 class="enter-mask text-4xl leading-none tracking-[-0.045em]"><span class="enter-rise">Enlaces de escucha</span></h1>
			<p class="enter-follow text-muted-foreground text-pretty">
				Un enlace privado a la emisión en MP3, para escuchar en VLC, una app de radio o un altavoz sin
				abrir esta web. Cada enlace es tuyo: no lo compartas.
			</p>
		</div>

		{#if form?.created}
			<Card.Root class="enter-follow border-primary/40 bg-white/4 backdrop-blur-xl">
				<Card.Header>
					<h2 class="text-xl font-medium tracking-[-0.02em]">«{form.created.name}» está listo</h2>
					<Card.Description>Cópialo ahora: por seguridad no podremos volver a enseñártelo.</Card.Description>
				</Card.Header>
				<Card.Content class="grid gap-3 sm:grid-cols-[1fr_auto]">
					<Input value={form.created.url} readonly class="font-mono text-sm" onfocus={(e) => e.currentTarget.select()} />
					<Button size="lg" onclick={() => copy(form!.created!.url)}>
						{#if copied}<Check />Copiado{:else}<Copy />Copiar{/if}
					</Button>
				</Card.Content>
			</Card.Root>
		{/if}

		<Card.Root class="enter-follow bg-white/4 backdrop-blur-xl" style="--i: 1">
			<Card.Header>
				<h2 class="flex items-center gap-2.5 text-xl font-medium tracking-[-0.02em]">
					<Link class="text-muted-foreground size-5" />
					Tus enlaces
				</h2>
				<Card.Description>
					Ponle a cada uno el nombre del sitio donde lo usas. Si un enlace se filtra, bórralo y deja de sonar.
				</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-5">
				{#if data.links.length}
					<ul class="grid divide-y divide-white/10 rounded-xl border border-white/10">
						{#each data.links as link (link.id)}
							<li class="flex items-center gap-3 py-1.5 pr-1.5 pl-4">
								<div class="grid min-w-0 flex-1 gap-0.5 py-1 leading-snug">
									<span class="flex items-center gap-2">
										<span class="truncate font-medium">{link.name}</span>
										{#if link.active}<Badge>Sonando{link.active > 1 ? ` ×${link.active}` : ''}</Badge>{/if}
									</span>
									<span class="text-muted-foreground font-mono text-xs">…{link.hint}.mp3</span>
									<span class="text-muted-foreground text-sm">
										{link.lastUsedAt ? `Usado el ${date(link.lastUsedAt)} · ${duration(link.listened)} escuchados` : `Creado el ${date(link.createdAt)} · sin usar`}
									</span>
								</div>
								<form method="POST" action="?/delete" use:enhance={submit}>
									<input type="hidden" name="id" value={link.id} />
									<Button
										type="submit"
										variant="ghost"
										size="icon-lg"
										class="size-11 hover:bg-white/10"
										disabled={saving}
										aria-label="Borrar el enlace {link.name}"
									>
										<Trash2 />
									</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}

				{#if data.links.length < data.max}
					<form method="POST" action="?/create" use:enhance={submit} class="grid gap-2">
						<Label for="name">Nuevo enlace</Label>
						<div class="grid gap-3 sm:grid-cols-[1fr_auto]">
							<Input id="name" name="name" placeholder="VLC del portátil" maxlength={60} required value={form && 'name' in form ? form.name : ''} />
							<Button type="submit" size="lg" variant={data.links.length ? 'secondary' : 'default'} disabled={saving}>
								{#if saving}<LoaderCircle class="animate-spin" />{:else}<Plus />{/if}
								Crear enlace
							</Button>
						</div>
					</form>
				{/if}

				{#if form?.error || form?.notice}
					<Alert.Root variant={form.error ? 'destructive' : 'default'}>
						<Alert.Description>{form.error ?? form.notice}</Alert.Description>
					</Alert.Root>
				{/if}
			</Card.Content>
		</Card.Root>
	</main>
</div>
</div>

<style>
	.stage {
		background: radial-gradient(70% 50% at 50% -10%, color-mix(in oklab, #a1ffcb 18%, transparent), transparent 70%);
	}
</style>

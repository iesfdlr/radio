<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Fingerprint from '@lucide/svelte/icons/fingerprint';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Brand from '#lib/components/brand.svelte';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let saving = $state(false);
	let adding = $state(false);
	// Result of adding a passkey, which happens in the browser rather than through a form action.
	let passkeyResult = $state<{ error?: string; notice?: string } | null>(null);

	const passwordResult = $derived(form?.section === 'password' ? form : null);
	const passkeysResult = $derived(passkeyResult ?? (form?.section === 'passkeys' ? form : null));

	const submit = () => {
		saving = true;
		passkeyResult = null;
		return async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => {
			await update();
			saving = false;
		};
	};

	// Names the passkey after the device, so the list tells them apart.
	function deviceName() {
		const agent = navigator.userAgent;
		if (/iPhone|iPad/.test(agent)) return 'iPhone o iPad';
		if (/Android/.test(agent)) return 'Android';
		if (/Mac/.test(agent)) return 'Mac';
		if (/Windows/.test(agent)) return 'Windows';
		if (/Linux/.test(agent)) return 'Linux';
		return 'Passkey';
	}

	async function addPasskey() {
		adding = true;
		passkeyResult = null;
		try {
			const { authClient, cancelled } = await import('#lib/auth-client.ts');
			const { error } = await authClient.passkey.addPasskey({ name: deviceName() });
			if (!error) {
				passkeyResult = { notice: 'Passkey añadida. Ya puedes entrar con ella.' };
				await invalidateAll();
			} else if (!cancelled(error)) {
				passkeyResult = {
					error: /registered/i.test(`${'code' in error ? error.code : ''} ${error.message ?? ''}`)
						? 'Este dispositivo ya tiene una passkey para tu cuenta.'
						: 'No pudimos añadir la passkey. Inténtalo de nuevo.'
				};
			}
		} catch {
			passkeyResult = { error: 'Tu navegador no puede crear passkeys aquí.' };
		} finally {
			adding = false;
		}
	}

	const date = (value: Date) =>
		value.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
</script>

<svelte:head>
	<title>Tu cuenta · Radio FDLR</title>
</svelte:head>

<div class="scheme-dark bg-background text-foreground relative isolate min-h-dvh overflow-clip">
<div class="stage pointer-events-none absolute inset-0 -z-20"></div>
<div class="grain pointer-events-none absolute inset-0 -z-10"></div>
<div class="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 sm:px-6">
	<header class="flex h-18 items-center justify-between gap-4">
		<Brand />
		<Button href="/" variant="ghost" size="lg" class="-mr-3 hover:bg-white/10">
			<ArrowLeft />
			Volver a la radio
		</Button>
	</header>

	<main class="grid gap-6 py-8">
		<div class="grid gap-2">
			<h1 class="enter-mask text-4xl leading-none tracking-[-0.045em]"><span class="enter-rise">Tu cuenta</span></h1>
			<p class="enter-follow text-muted-foreground break-all">{data.email}</p>
		</div>

		<Card.Root class="enter-follow bg-white/4 backdrop-blur-xl" style="--i: 1">
			<Card.Header>
				<h2 class="flex items-center gap-2.5 text-xl font-medium tracking-[-0.02em]">
					<KeyRound class="text-muted-foreground size-5" />
					Contraseña
				</h2>
				<Card.Description>
					{data.hasPassword
						? 'Ya puedes entrar con tu correo y tu contraseña. Escribe otra para cambiarla.'
						: 'Crea una para entrar sin esperar al código del correo.'}
				</Card.Description>
			</Card.Header>
			<Card.Content>
				<form method="POST" action="?/password" use:enhance={submit} class="grid gap-5">
					<!-- Lets password managers save the new password under the right account. -->
					<input type="email" name="username" autocomplete="username" value={data.email} hidden readonly />
					<div class="grid gap-2">
						<Label for="password">{data.hasPassword ? 'Nueva contraseña' : 'Contraseña'}</Label>
						<Input id="password" name="password" type="password" autocomplete="new-password" minlength={8} required />
						<p class="text-muted-foreground text-sm">Al menos 8 caracteres.</p>
					</div>
					<div class="grid gap-2">
						<Label for="confirm">Repite la contraseña</Label>
						<Input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength={8} required />
					</div>
					<Button type="submit" size="lg" class="sm:justify-self-start" disabled={saving}>
						{#if saving}<LoaderCircle class="animate-spin" />{/if}
						{data.hasPassword ? 'Cambiar contraseña' : 'Crear contraseña'}
					</Button>
				</form>
				{#if passwordResult}
					<Alert.Root variant={passwordResult.error ? 'destructive' : 'default'} class="mt-5">
						<Alert.Description>{passwordResult.error ?? passwordResult.notice}</Alert.Description>
					</Alert.Root>
				{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root class="enter-follow bg-white/4 backdrop-blur-xl" style="--i: 2">
			<Card.Header>
				<h2 class="flex items-center gap-2.5 text-xl font-medium tracking-[-0.02em]">
					<Fingerprint class="text-muted-foreground size-5" />
					Passkeys
				</h2>
				<Card.Description>Entra con la huella, la cara o el PIN de tu dispositivo, sin escribir nada.</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-5">
				{#if data.passkeys.length}
					<ul class="grid divide-y divide-white/10 rounded-xl border border-white/10">
						{#each data.passkeys as passkey (passkey.id)}
							<li class="flex items-center gap-3 py-1.5 pr-1.5 pl-4">
								<div class="grid min-w-0 flex-1 leading-snug">
									<span class="truncate font-medium">{passkey.name}</span>
									<span class="text-muted-foreground text-sm">Añadida el {date(passkey.createdAt)}</span>
								</div>
								<form method="POST" action="?/deletePasskey" use:enhance={submit}>
									<input type="hidden" name="id" value={passkey.id} />
									<Button
										type="submit"
										variant="ghost"
										size="icon-lg"
										class="size-11 hover:bg-white/10"
										disabled={saving}
										aria-label="Quitar la passkey {passkey.name}"
									>
										<Trash2 />
									</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
				<Button size="lg" variant={data.passkeys.length ? 'secondary' : 'default'} class="sm:justify-self-start" onclick={addPasskey} disabled={adding}>
					{#if adding}<LoaderCircle class="animate-spin" />{:else}<Plus />{/if}
					Añadir una passkey
				</Button>
				{#if passkeysResult}
					<Alert.Root variant={passkeysResult.error ? 'destructive' : 'default'}>
						<Alert.Description>{passkeysResult.error ?? passkeysResult.notice}</Alert.Description>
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

<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { REGEXP_ONLY_DIGITS } from 'bits-ui';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Fingerprint from '@lucide/svelte/icons/fingerprint';
	import Brand from '#lib/components/brand.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as InputOTP from '#lib/components/ui/input-otp/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { rememberMethod, type LoginMethod } from '#lib/login-method.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let sending = $state(false);
	let code = $state('');
	let verifyForm = $state<HTMLFormElement>();
	// svelte-ignore state_referenced_locally
	let method = $state<LoginMethod>(form?.step === 'password' ? 'password' : data.method);
	// Errors from the passkey prompt, which runs in the browser rather than through a form action.
	let passkeyError = $state('');

	const intros: Record<LoginMethod, string> = {
		code: 'Usa tu correo del instituto y te enviaremos un código.',
		password: 'Entra con tu correo y la contraseña que creaste en tu cuenta.',
		passkey: 'Entra con la huella, la cara o el PIN de tu dispositivo.'
	};

	async function signInWithPasskey() {
		sending = true;
		passkeyError = '';
		try {
			const { authClient, cancelled } = await import('#lib/auth-client.ts');
			const { error } = await authClient.signIn.passkey();
			if (!error) {
				rememberMethod('passkey');
				await goto('/', { invalidateAll: true });
			} else if (!cancelled(error)) {
				passkeyError = 'No reconocemos esta passkey. Entra con un código y añádela desde tu cuenta.';
			}
		} catch {
			passkeyError = 'Tu navegador no puede usar passkeys aquí. Prueba con otro método.';
		} finally {
			sending = false;
		}
	}

	const submit = () => {
		sending = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			sending = false;
			code = '';
		};
	};
</script>

<div class="scheme-dark bg-background text-foreground relative isolate min-h-dvh overflow-clip">
<div class="stage pointer-events-none absolute inset-0 -z-20"></div>
<div class="grain pointer-events-none absolute inset-0 -z-10"></div>
<main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-4 py-10 sm:px-6">
	<Brand />

	<Card.Root class="enter-follow bg-white/4 backdrop-blur-xl [--card-spacing:--spacing(8)] max-sm:[--card-spacing:--spacing(6)]">
		{#if form?.step === 'code'}
			<Card.Header>
				<h1 class="enter-mask text-4xl leading-none tracking-[-0.045em]"><span class="enter-rise">Revisa tu correo</span></h1>
				<Card.Description>
					Hemos enviado un código de 6 cifras a
					<span class="text-foreground font-medium break-all">{form.email}</span>. Caduca en 10 minutos.
				</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-5">
				<form method="POST" action="?/verify" use:enhance={submit} bind:this={verifyForm} class="grid gap-5">
					<input type="hidden" name="email" value={form.email} />
					<input type="hidden" name="code" value={code} />
					<div class="grid gap-2">
						<Label for="code">Código</Label>
						<InputOTP.Root
							id="code"
							maxlength={6}
							pattern={REGEXP_ONLY_DIGITS}
							bind:value={code}
							onComplete={() => verifyForm?.requestSubmit()}
						>
							{#snippet children({ cells })}
								<InputOTP.Group>
									{#each cells.slice(0, 3) as cell (cell)}
										<InputOTP.Slot {cell} />
									{/each}
								</InputOTP.Group>
								<InputOTP.Separator />
								<InputOTP.Group>
									{#each cells.slice(3) as cell (cell)}
										<InputOTP.Slot {cell} />
									{/each}
								</InputOTP.Group>
							{/snippet}
						</InputOTP.Root>
					</div>
					<Button type="submit" size="lg" disabled={sending || code.length < 6}>
						{#if sending}<LoaderCircle class="animate-spin" />{/if}
						Entrar
					</Button>
				</form>
				<form method="POST" action="?/send" use:enhance={submit} class="flex items-center justify-between">
					<input type="hidden" name="email" value={form.email} />
					<Button type="submit" variant="link" class="h-11 px-0 text-muted-foreground" disabled={sending}>
						Enviar otro código
					</Button>
					<Button href="/entrar" variant="link" class="h-11 px-0 text-muted-foreground">Cambiar correo</Button>
				</form>
			</Card.Content>
		{:else}
			<Card.Header>
				<h1 class="enter-mask text-4xl leading-none tracking-[-0.045em]"><span class="enter-rise">Entra para escuchar</span></h1>
				<Card.Description>{intros[method]}</Card.Description>
			</Card.Header>
			<Card.Content>
				<Tabs.Root bind:value={method} onValueChange={() => (passkeyError = '')} class="gap-6">
					<Tabs.List class="w-full group-data-horizontal/tabs:h-11" aria-label="Forma de entrar">
						<Tabs.Trigger value="code">Código</Tabs.Trigger>
						<Tabs.Trigger value="password">Contraseña</Tabs.Trigger>
						<Tabs.Trigger value="passkey">Passkey</Tabs.Trigger>
					</Tabs.List>

					<Tabs.Content value="code">
						<form method="POST" action="?/send" use:enhance={submit} class="grid gap-5">
							<div class="grid gap-2">
								<Label for="email" class="text-sm">Correo del instituto</Label>
								<Input
									id="email"
									name="email"
									type="email"
									autocomplete="email"
									placeholder="nombre@g.educaand.es"
									value={form?.email ?? ''}
									required
								/>
							</div>
							<Button type="submit" size="lg" disabled={sending}>
								{#if sending}<LoaderCircle class="animate-spin" />{/if}
								Enviar código
							</Button>
						</form>
					</Tabs.Content>

					<Tabs.Content value="password">
						<form method="POST" action="?/password" use:enhance={submit} class="grid gap-5">
							<div class="grid gap-2">
								<Label for="password-email" class="text-sm">Correo del instituto</Label>
								<Input
									id="password-email"
									name="email"
									type="email"
									autocomplete="username"
									placeholder="nombre@g.educaand.es"
									value={form?.email ?? ''}
									required
								/>
							</div>
							<div class="grid gap-2">
								<Label for="password" class="text-sm">Contraseña</Label>
								<Input id="password" name="password" type="password" autocomplete="current-password" required />
							</div>
							<Button type="submit" size="lg" disabled={sending}>
								{#if sending}<LoaderCircle class="animate-spin" />{/if}
								Entrar
							</Button>
							<p class="text-muted-foreground text-sm">
								¿Aún no tienes contraseña u olvidaste la tuya? Entra con un código y créala en tu cuenta.
							</p>
						</form>
					</Tabs.Content>

					<Tabs.Content value="passkey" class="grid gap-5">
						<Button size="lg" onclick={signInWithPasskey} disabled={sending}>
							{#if sending}<LoaderCircle class="animate-spin" />{:else}<Fingerprint />{/if}
							Entrar con passkey
						</Button>
						<p class="text-muted-foreground text-sm">
							La primera vez, entra con un código y añade una passkey desde tu cuenta.
						</p>
					</Tabs.Content>
				</Tabs.Root>
			</Card.Content>
		{/if}
	</Card.Root>

	{#if form?.error || passkeyError}
		<Alert.Root variant="destructive">
			<Alert.Description>{passkeyError || form?.error}</Alert.Description>
		</Alert.Root>
	{:else if form && 'notice' in form && form.notice}
		<Alert.Root>
			<Alert.Description>{form.notice}</Alert.Description>
		</Alert.Root>
	{/if}

	<p class="enter-follow text-muted-foreground text-center text-sm" style="--i: 1">
		¿Gestionas la radio? <a href="/login" class="link text-foreground">Administración</a>
	</p>
</main>
</div>

<style>
	/* A mint stage light from above, the palette's one accent. */
	.stage {
		background:
			radial-gradient(70% 50% at 50% -10%, color-mix(in oklab, #a1ffcb 22%, transparent), transparent 70%),
			radial-gradient(40% 35% at 85% 110%, color-mix(in oklab, #a1ffcb 8%, transparent), transparent 70%);
	}
</style>

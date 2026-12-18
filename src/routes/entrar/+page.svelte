<script lang="ts">
	import { enhance } from '$app/forms';
	import { REGEXP_ONLY_DIGITS } from 'bits-ui';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Brand from '#lib/components/brand.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as InputOTP from '#lib/components/ui/input-otp/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	let sending = $state(false);
	let code = $state('');
	let verifyForm = $state<HTMLFormElement>();

	const submit = () => {
		sending = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			sending = false;
			code = '';
		};
	};
</script>

<main class="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-5 py-10">
	<Brand />

	<Card.Root>
		{#if form?.step === 'code'}
			<Card.Header>
				<Card.Title class="text-xl">Revisa tu correo</Card.Title>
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
										<InputOTP.Slot {cell} class="size-11 text-lg" />
									{/each}
								</InputOTP.Group>
								<InputOTP.Separator />
								<InputOTP.Group>
									{#each cells.slice(3) as cell (cell)}
										<InputOTP.Slot {cell} class="size-11 text-lg" />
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
					<Button type="submit" variant="link" class="h-auto px-0 text-muted-foreground" disabled={sending}>
						Enviar otro código
					</Button>
					<Button href="/entrar" variant="link" class="h-auto px-0 text-muted-foreground">Cambiar correo</Button>
				</form>
			</Card.Content>
		{:else}
			<Card.Header>
				<Card.Title class="text-xl">Entra para escuchar</Card.Title>
				<Card.Description>Usa tu correo del instituto y te enviaremos un código.</Card.Description>
			</Card.Header>
			<Card.Content>
				<form method="POST" action="?/send" use:enhance={submit} class="grid gap-5">
					<div class="grid gap-2">
						<Label for="email">Correo</Label>
						<Input
							id="email"
							name="email"
							type="email"
							autocomplete="email"
							placeholder="nombre@g.educaand.es"
							value={form?.email ?? ''}
							class="h-10"
							required
						/>
					</div>
					<Button type="submit" size="lg" disabled={sending}>
						{#if sending}<LoaderCircle class="animate-spin" />{/if}
						Enviar código
					</Button>
				</form>
			</Card.Content>
		{/if}
	</Card.Root>

	{#if form?.error}
		<Alert.Root variant="destructive">
			<Alert.Description>{form.error}</Alert.Description>
		</Alert.Root>
	{:else if form && 'notice' in form && form.notice}
		<Alert.Root>
			<Alert.Description>{form.notice}</Alert.Description>
		</Alert.Root>
	{/if}

	<p class="text-muted-foreground text-center text-sm">
		¿Gestionas la radio? <a href="/login" class="text-foreground underline underline-offset-4">Administración</a>
	</p>
</main>

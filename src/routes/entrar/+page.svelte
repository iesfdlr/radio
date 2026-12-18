<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	let sending = $state(false);

	const submit = () => {
		sending = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			sending = false;
		};
	};
</script>

<main>
	<div class="wordmark">Radio FDLR</div>

	<section>
		<h1>La radio del <em>instituto</em>, solo para el instituto.</h1>

		{#if form?.step === 'code'}
			<p class="lead">
				Te hemos enviado un código de 6 cifras a <strong>{form.email}</strong>. Escríbelo aquí.
			</p>
			<form method="POST" action="?/verify" use:enhance={submit}>
				<input type="hidden" name="email" value={form.email} />
				<label>
					<span>Código</span>
					<!-- svelte-ignore a11y_autofocus -->
					<input
						class="code"
						name="code"
						inputmode="numeric"
						autocomplete="one-time-code"
						pattern="[0-9 ]*"
						maxlength="7"
						placeholder="000000"
						required
						autofocus
					/>
				</label>
				<button disabled={sending}>{sending ? 'Comprobando…' : 'Entrar y escuchar'}</button>
			</form>
			<form method="POST" action="?/send" use:enhance={submit} class="secondary">
				<input type="hidden" name="email" value={form.email} />
				<button class="link" disabled={sending}>Enviar otro código</button>
				<a href="/entrar" class="link">Usar otro correo</a>
			</form>
		{:else}
			<p class="lead">Entra con tu correo del instituto y te enviaremos un código para escuchar.</p>
			<form method="POST" action="?/send" use:enhance={submit}>
				<label>
					<span>Correo</span>
					<!-- svelte-ignore a11y_autofocus -->
					<input
						name="email"
						type="email"
						autocomplete="email"
						placeholder="nombre@g.educaand.es"
						value={form?.email ?? ''}
						required
						autofocus
					/>
				</label>
				<button disabled={sending}>{sending ? 'Enviando…' : 'Enviarme un código'}</button>
			</form>
		{/if}

		{#if form?.error}
			<p class="message error" role="alert">{form.error}</p>
		{:else if form && 'notice' in form && form.notice}
			<p class="message">{form.notice}</p>
		{/if}
	</section>

	<footer>
		<span>IES Fernando de los Ríos · Málaga</span>
		<a href="/login">Administración</a>
	</footer>
</main>

<style>
	main {
		min-height: 100dvh;
		max-width: 30rem;
		margin: 0 auto;
		padding: 2rem 1.5rem;
		display: grid;
		grid-template-rows: auto 1fr auto;
		gap: 2rem;
	}
	section {
		align-self: center;
	}
	h1 {
		font-size: clamp(2.1rem, 8vw, 2.9rem);
		line-height: 1.02;
		letter-spacing: -0.035em;
		font-weight: 800;
		margin: 0 0 1rem;
	}
	em {
		font-style: normal;
		color: var(--accent);
	}
	.lead {
		color: var(--muted);
		line-height: 1.5;
		margin: 0 0 2rem;
	}
	.lead strong {
		color: var(--paper);
		word-break: break-all;
	}
	form {
		display: grid;
		gap: 1rem;
	}
	label {
		display: grid;
		gap: 0.4rem;
	}
	label span {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		color: var(--muted);
	}
	input {
		width: 100%;
		background: var(--panel);
		border: 1px solid var(--line);
		border-radius: 0.9rem;
		padding: 0.95rem 1rem;
		font-size: 1.05rem;
		outline: none;
		transition: border-color 0.15s;
	}
	input:focus {
		border-color: var(--accent);
	}
	.code {
		font-size: 1.8rem;
		letter-spacing: 0.4em;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	button {
		border: 0;
		border-radius: 999px;
		padding: 1rem;
		font-weight: 700;
		font-size: 1rem;
		background: var(--accent);
		color: var(--accent-ink);
		cursor: pointer;
		transition: transform 0.1s, opacity 0.15s;
	}
	button:active {
		transform: scale(0.98);
	}
	button:disabled {
		opacity: 0.6;
		cursor: progress;
	}
	.secondary {
		display: flex;
		justify-content: space-between;
		margin-top: 1rem;
	}
	.link {
		background: none;
		padding: 0;
		color: var(--muted);
		font-weight: 500;
		font-size: 0.9rem;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.message {
		margin: 1.25rem 0 0;
		padding: 0.8rem 1rem;
		border-radius: 0.8rem;
		background: var(--panel);
		color: var(--muted);
		font-size: 0.95rem;
	}
	.error {
		background: #ff3b3b1c;
		color: #ffb4a8;
	}
	footer {
		display: flex;
		justify-content: space-between;
		color: var(--muted);
		font-size: 0.8rem;
	}
	footer a {
		color: inherit;
	}
</style>

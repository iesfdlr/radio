<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Link from '@lucide/svelte/icons/link';
	import LogOut from '@lucide/svelte/icons/log-out';
	import UserRound from '@lucide/svelte/icons/user-round';
	import Brand from '#lib/components/brand.svelte';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { cn } from '#lib/utils.ts';

	let { email, items }: { email: string; items: Snippet | null } = $props();
	let logoutForm = $state<HTMLFormElement>();

	// The site's sections. Add new pages here.
	const links = [{ href: '/', label: 'En directo' }];

	const initial = $derived(email[0]?.toUpperCase() ?? '?');
	const name = $derived(email.split('@')[0]);
	const current = (href: string) => (href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href));
</script>

<form method="POST" action="/entrar?/logout" bind:this={logoutForm} hidden></form>

<header class="scheme-dark text-foreground absolute inset-x-0 top-0 z-10">
	<div class="mx-auto flex h-18 w-full max-w-7xl items-center gap-4 px-4 sm:gap-8 sm:px-8 lg:px-12">
		<a href="/" class="rounded-md" aria-label="Radio FDLR, inicio"><Brand /></a>

		{#if links.length > 1}
			<nav aria-label="Secciones" class="flex items-center gap-1 max-sm:hidden">
				{#each links as link (link.href)}
					<a
						href={link.href}
						aria-current={current(link.href) ? 'page' : undefined}
						class={cn(
							'text-muted-foreground hover:text-foreground flex h-11 items-center rounded-full px-4 text-sm font-medium transition-colors hover:bg-white/8',
							current(link.href) && 'text-foreground bg-white/8'
						)}
					>
						{link.label}
					</a>
				{/each}
			</nav>
		{/if}

		<div class="ml-auto flex items-center gap-3">
			{@render items?.()}

			<DropdownMenu.Root>
				<DropdownMenu.Trigger class="rounded-full transition-transform hover:scale-105 active:scale-95">
					<Avatar.Root class="size-11">
						<Avatar.Fallback class="bg-white/10 font-medium">{initial}</Avatar.Fallback>
					</Avatar.Root>
					<span class="sr-only">Tu perfil</span>
				</DropdownMenu.Trigger>
				<!-- Portaled to <body>, outside the pages' dark wrapper, so it sets the scheme itself. -->
				<DropdownMenu.Content align="end" class="scheme-dark w-72">
					<!-- The profile card: who is logged in, then what they can do. -->
					<div class="flex items-center gap-3 px-2 py-2.5">
						<Avatar.Root class="size-11">
							<Avatar.Fallback class="bg-primary text-primary-foreground text-lg font-medium">{initial}</Avatar.Fallback>
						</Avatar.Root>
						<div class="grid min-w-0 leading-snug">
							<span class="truncate font-medium">{name}</span>
							<span class="text-muted-foreground truncate text-sm">{email}</span>
						</div>
					</div>
					<DropdownMenu.Separator />
					<DropdownMenu.Item>
						{#snippet child({ props })}
							<a href="/cuenta" {...props}>
								<UserRound />
								<span class="grid leading-snug">
									Tu cuenta
									<span class="text-muted-foreground text-xs">Contraseña y passkeys</span>
								</span>
							</a>
						{/snippet}
					</DropdownMenu.Item>
					<DropdownMenu.Item>
						{#snippet child({ props })}
							<a href="/enlaces" {...props}>
								<Link />
								<span class="grid leading-snug">
									Enlaces de escucha
									<span class="text-muted-foreground text-xs">Para VLC y otras apps</span>
								</span>
							</a>
						{/snippet}
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => logoutForm?.requestSubmit()}>
						<LogOut />
						Cerrar sesión
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>
	</div>
</header>

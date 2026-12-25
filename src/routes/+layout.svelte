<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const TABS = [
		{ href: '/', name: 'Modelo 720' },
		{ href: '/analisis', name: 'Análisis' },
		{ href: '/ayuda', name: 'Ayuda' }
	];

	const current = $derived(page.url.pathname.replace(/(.)\/$/, '$1'));

	const ANALYTICS_ID = 'G-VJWVXQFV3L';

	onMount(() => {
		// Solo en producción: ni en local ni en las vistas previas de Netlify.
		if (location.hostname !== 'ibd6.netlify.app') return;
		const w = window as unknown as { dataLayer: unknown[] };
		w.dataLayer ??= [];
		function gtag(..._args: unknown[]) {
			// gtag.js espera el objeto `arguments`, no un array.
			// eslint-disable-next-line prefer-rest-params
			w.dataLayer.push(arguments);
		}
		gtag('js', new Date());
		gtag('config', ANALYTICS_ID);
		const script = document.createElement('script');
		script.async = true;
		script.src = `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}`;
		document.head.append(script);
	});
</script>

<header class="border-b border-stone-200 bg-white">
	<div class="mx-auto flex max-w-7xl items-center gap-5 px-4 sm:gap-8 sm:px-6">
		<a href="/" class="font-semibold">IBD6</a>
		<nav class="flex flex-1 gap-4 text-sm sm:gap-6" aria-label="Principal">
			{#each TABS as { href, name } (href)}
				<a
					{href}
					aria-current={href === current ? 'page' : undefined}
					class={['-mb-px border-b-2 py-3', href === current ? 'border-accent font-medium' : 'border-transparent text-stone-600 hover:text-stone-900']}
				>
					{name}
				</a>
			{/each}
		</nav>
		<a href="https://github.com/leinad87/IBD6" class="text-sm text-stone-600 hover:underline">GitHub</a>
	</div>
</header>

<main class="mx-auto max-w-7xl px-4 py-8 sm:px-6">
	{@render children()}
</main>

<footer class="mx-auto max-w-7xl px-4 pb-10 text-sm text-stone-600 sm:px-6">
	<p class="border-t border-stone-200 pt-5">
		Este software puede tener errores: revisa el fichero antes de presentarlo. Úsalo bajo tu responsabilidad. Si te ha
		servido, puedes <a class="link" href="https://paypal.me/leinad87">invitarme a un café</a>.
	</p>
</footer>

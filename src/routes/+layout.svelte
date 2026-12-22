<script lang="ts">
	import './layout.css';
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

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
	<div class="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
		<a href="/" class="font-semibold">IBD6 <span class="font-normal text-stone-600">· Modelo 720</span></a>
		<nav class="flex gap-5 text-sm">
			<a href="/ayuda" class="hover:underline">Ayuda</a>
			<a href="https://github.com/leinad87/IBD6" class="hover:underline">GitHub</a>
		</nav>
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

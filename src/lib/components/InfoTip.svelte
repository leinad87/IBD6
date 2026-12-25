<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Icono de información. Usa `popover` para que no lo recorte una tabla con desplazamiento. */
	let { label, children }: { label: string; children: Snippet } = $props();
	const id = $props.id();
	let button: HTMLButtonElement;
	let tip: HTMLDivElement;

	function place(event: ToggleEvent) {
		if (event.newState !== 'open') return;
		const box = button.getBoundingClientRect();
		const left = Math.min(box.left, document.documentElement.clientWidth - tip.offsetWidth - 12);
		tip.style.left = `${Math.max(12, left)}px`;
		tip.style.top =
			box.bottom + tip.offsetHeight + 12 > window.innerHeight
				? `${Math.max(12, box.top - tip.offsetHeight - 6)}px`
				: `${box.bottom + 6}px`;
	}
</script>

<svelte:window onscrollcapture={() => tip?.matches(':popover-open') && tip.hidePopover()} />

<button
	bind:this={button}
	type="button"
	popovertarget={id}
	aria-label={label}
	class="relative inline-flex size-4 items-center justify-center rounded-full align-[-2px] text-stone-500 after:absolute after:-inset-1.5 hover:text-stone-900"
>
	<svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
		<circle cx="8" cy="8" r="6.75" />
		<path d="M8 7.25v4" stroke-linecap="round" />
		<circle cx="8" cy="4.75" r=".9" fill="currentColor" stroke="none" />
	</svg>
</button>
<div
	bind:this={tip}
	{id}
	popover="auto"
	ontoggle={place}
	class="fixed m-0 w-72 max-w-[calc(100vw-24px)] space-y-2 rounded-lg border border-stone-200 bg-white p-4 text-left text-sm font-normal whitespace-normal text-stone-700 shadow-lg"
>
	{@render children()}
</div>

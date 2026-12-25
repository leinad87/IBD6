<script lang="ts">
	/**
	 * Barras horizontales con el importe escrito al lado: hace de gráfico y de tabla.
	 * Con algún valor negativo, las barras parten del centro hacia cada lado.
	 */
	interface Item {
		label: string;
		value: number;
		/** Importe ya formateado. */
		text: string;
		/** Dato secundario. */
		note?: string;
		/** Inicio de la barra si no parte de cero (cascada). */
		from?: number;
		/** Barra en gris: totales o referencias. */
		muted?: boolean;
	}
	let { items }: { items: Item[] } = $props();

	const edges = $derived(items.flatMap((i) => [i.from ?? 0, (i.from ?? 0) + i.value]));
	const min = $derived(Math.min(0, ...edges));
	const span = $derived(Math.max(0, ...edges) - min || 1);
	const at = (value: number) => ((value - min) / span) * 100;
</script>

<ul class="space-y-2.5 text-sm">
	{#each items as { label, value, text, note, from = 0, muted }, i (i)}
		<li>
			<div class="flex items-baseline justify-between gap-3">
				<span class="min-w-0 truncate" title={label}>{label}</span>
				<span class="shrink-0 tabular-nums">
					{text}{#if note}<span class="ml-2 inline-block min-w-14 text-right text-stone-600">{note}</span>{/if}
				</span>
			</div>
			<div class="relative mt-1 h-2" aria-hidden="true">
				{#if min < 0}<span class="absolute -inset-y-1 w-px bg-stone-300" style:left="{at(0)}%"></span>{/if}
				<span
					class={[
						'absolute inset-y-0 min-w-0.5',
						value < 0 ? 'rounded-l' : 'rounded-r',
						muted ? 'bg-stone-400' : value < 0 ? 'bg-negative' : 'bg-accent'
					]}
					style:left="{at(Math.min(from, from + value))}%"
					style:width="{(Math.abs(value) / span) * 100}%"
				></span>
			</div>
		</li>
	{/each}
</ul>

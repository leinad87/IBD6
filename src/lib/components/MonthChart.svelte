<script lang="ts">
	import { formatEur, formatWholeEur } from './format.ts';

	let { months }: { months: { month: string; value: number }[] } = $props();
	let active = $state<number>();

	const short = new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' });
	const long = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' });
	const date = (month: string) => new Date(`${month}-01T00:00:00Z`);

	const max = $derived(Math.max(0, ...months.map((m) => m.value)));
	const min = $derived(Math.min(0, ...months.map((m) => m.value)));
	const span = $derived(max - min || 1);
	const top = $derived(months.findIndex((m) => m.value === max));
	/** El mes señalado o, si no hay, el de más cobros. */
	const shown = $derived(months[active ?? top]);
</script>

<p class="text-sm text-stone-600" aria-live="polite">
	{active === undefined ? 'Mes con más cobros: ' : ''}{long.format(date(shown.month))},
	<span class="font-medium text-stone-900 tabular-nums">{formatEur(shown.value)}</span>
</p>
<div class="mt-3 flex" role="group" aria-label="Dividendos brutos por mes" onpointerleave={() => (active = undefined)}>
	{#each months as { month, value }, i (month)}
		<button
			type="button"
			class="group min-w-0 flex-1 px-px"
			aria-label="{long.format(date(month))}: {formatEur(value)}"
			onpointerenter={() => (active = i)}
			onfocus={() => (active = i)}
			onblur={() => (active = undefined)}
		>
			<span class={['relative block h-36 border-stone-300', min === 0 && 'border-b']}>
				{#if value}
					<span
						class={[
							'absolute left-1/2 w-full max-w-6 -translate-x-1/2',
							value < 0 ? 'rounded-b bg-negative' : 'rounded-t bg-accent',
							active !== undefined && active !== i && 'opacity-50'
						]}
						style:bottom="{((Math.min(value, 0) - min) / span) * 100}%"
						style:height="{(Math.abs(value) / span) * 100}%"
					></span>
				{/if}
			</span>
			<span class="mt-1 block truncate text-xs text-stone-600" aria-hidden="true">
				<span class="sm:hidden">{months.length > 12 ? '' : short.format(date(month))[0].toUpperCase()}</span>
				<span class="hidden sm:inline">
					{months.length > 12 ? (month.endsWith('-01') ? month.slice(2, 4) : '') : short.format(date(month))}
				</span>
			</span>
		</button>
	{/each}
</div>
<p class="sr-only">Máximo {formatWholeEur(max)}</p>

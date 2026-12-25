<script lang="ts">
	import { analyze, foldOthers, type Slice } from '#lib/analysis/analyze.ts';
	import BarList from '#lib/components/BarList.svelte';
	import FileDrop from '#lib/components/FileDrop.svelte';
	import MonthChart from '#lib/components/MonthChart.svelte';
	import { formatEur, formatNumber, formatPercent, formatWholeEur, signed } from '#lib/components/format.ts';
	import { session } from '#lib/state/session.svelte.ts';

	const TOP = 10;

	const data = $derived(analyze(session.full.assets, session.sources, session.rates, session.previous));
	const { activity, gain, concentration } = $derived(data);

	const kpis = $derived([
		...(gain
			? [
					{
						label: 'Plusvalía latente',
						value: signed(gain.amount, formatWholeEur),
						note: `${signed(gain.ratio, formatPercent)} sobre el coste${gain.coverage < 0.995 ? `, en el ${formatPercent(gain.coverage)} de la cartera` : ''}`
					}
				]
			: []),
		...(activity
			? [
					{
						label: 'Dividendos brutos',
						value: formatWholeEur(activity.dividends),
						note: `${formatWholeEur(activity.dividends - activity.withheld)} tras retenciones en origen`
					},
					{ label: 'Ganancia realizada', value: signed(activity.realized, formatWholeEur), note: 'Por ventas del periodo' },
					{ label: 'Comisiones', value: formatWholeEur(activity.commissions), note: 'De compraventa de valores' }
				]
			: []),
		{ label: 'Mayor posición', value: formatPercent(concentration.top1), note: data.holdings[0]?.name ?? '' },
		...(data.holdings.length > 5
			? [
					{
						label: 'Cinco mayores',
						value: formatPercent(concentration.top5),
						note: `Tan concentrada como ${formatNumber(Math.round(concentration.effective * 10) / 10)} posiciones iguales`
					}
				]
			: [])
	]);

	const breakdowns = $derived([
		{ title: 'Tipo de activo', slices: data.breakdowns.kind },
		{ title: 'Divisa', slices: data.breakdowns.currency },
		{ title: 'País del emisor', slices: data.breakdowns.country },
		...(data.breakdowns.broker.length > 1 ? [{ title: 'Broker', slices: data.breakdowns.broker }] : [])
	]);

	const gains = $derived(
		data.holdings.filter((h) => h.gain !== undefined).sort((a, b) => Math.abs(b.gain!) - Math.abs(a.gain!))
	);

	const sliceItems = (slices: Slice[]) =>
		slices.map((s) => ({ label: s.label, value: s.value, text: formatWholeEur(s.value), note: formatPercent(s.share), muted: s.label.startsWith('Otros (') }));

	/** Cada concepto empieza donde acaba el anterior; el primero y el último son saldos. */
	function waterfall(steps: { label: string; value: number }[]) {
		let level = 0;
		return steps.map(({ label, value }, i) => {
			const balance = i === 0 || i === steps.length - 1;
			const item = {
				label,
				value,
				text: balance ? formatWholeEur(value) : signed(value, formatWholeEur),
				from: balance ? 0 : level,
				muted: balance
			};
			level = balance ? value : level + value;
			return item;
		});
	}
</script>

<svelte:head>
	<title>Análisis de la cartera · IBD6</title>
	<meta name="description" content="Distribución, plusvalías, dividendos y comisiones de tu cartera, a partir de los extractos de tus brokers." />
</svelte:head>

<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Análisis de la cartera</h1>

{#each session.loadErrors as message (message)}
	<p role="alert" class="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{message}</p>
{/each}

{#if !data.holdings.length}
	<p class="mt-2 mb-6 max-w-2xl text-stone-700">
		{session.sources.length
			? 'Falta el tipo de cambio de tus valores. Complétalo en la pestaña Modelo 720.'
			: 'Carga tus extractos para ver la distribución, las plusvalías y los dividendos. Sirven los mismos ficheros que para el 720.'}
	</p>
	{#if !session.sources.length}<div class="max-w-3xl"><FileDrop onfiles={session.load} /></div>{/if}
{:else}
	<p class="mt-5 text-sm text-stone-600">Valor a 31 de diciembre de {session.declarant.year}</p>
	<p class="text-4xl font-semibold tracking-tight sm:text-5xl">{formatWholeEur(data.total)}</p>
	<p class="mt-1 text-sm text-stone-600">
		{data.holdings.length}
		{data.holdings.length === 1 ? 'valor' : 'valores'}. No incluye efectivo, derivados ni posiciones cortas.
	</p>

	{#if data.missingRates.length}
		<p class="mt-4 max-w-3xl rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
			Faltan los importes en {data.missingRates.join(', ')} porque no hay tipo de cambio.
		</p>
	{/if}

	<dl class="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 border-y border-stone-200 py-6 sm:grid-cols-3 xl:grid-cols-6">
		{#each kpis as { label, value, note } (label)}
			<div class="min-w-0">
				<dt class="text-sm text-stone-600">{label}</dt>
				<dd class="mt-0.5 text-xl font-semibold">{value}</dd>
				<dd class="mt-0.5 text-xs text-stone-600">{note}</dd>
			</div>
		{/each}
	</dl>

	<section class="mt-10" aria-labelledby="h-split">
		<h2 id="h-split" class="text-lg font-semibold">Distribución</h2>
		<div class={['mt-4 grid gap-x-10 gap-y-8 sm:grid-cols-2', breakdowns.length > 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3']}>
			{#each breakdowns as { title, slices } (title)}
				<div class="min-w-0">
					<h3 class="mb-3 text-sm font-medium text-stone-600">{title}</h3>
					<BarList items={sliceItems(foldOthers(slices, 6))} />
				</div>
			{/each}
		</div>
		<p class="hint mt-4">
			En un fondo o ETF, el país y la divisa son los del propio fondo, no los de las empresas en las que invierte.
		</p>
	</section>

	<div class="mt-10 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
		<section class="card min-w-0" aria-labelledby="h-top">
			<h2 id="h-top" class="mb-4 font-semibold">Mayores posiciones</h2>
			<BarList
				items={sliceItems(foldOthers(data.holdings.map((h) => ({ label: h.name, value: h.value, share: h.weight })), TOP))}
			/>
		</section>

		{#if gains.length}
			<section class="card min-w-0" aria-labelledby="h-gains">
				<h2 id="h-gains" class="font-semibold">Plusvalía latente por valor</h2>
				<p class="hint mb-4">
					{gains.length > TOP ? `Las ${TOP} de mayor importe. ` : ''}Valor actual menos coste, sin el efecto del tipo de cambio.
				</p>
				<BarList
					items={gains.slice(0, TOP).map((h) => ({
						label: h.name,
						value: h.gain!,
						text: signed(h.gain!, formatWholeEur),
						note: h.cost ? signed(h.gain! / h.cost, formatPercent) : undefined
					}))}
				/>
			</section>
		{/if}

		{#if activity?.payers.length}
			<section class="card min-w-0" aria-labelledby="h-dividends">
				<h2 id="h-dividends" class="mb-1 font-semibold">Dividendos</h2>
				{#if activity.months.length}<MonthChart months={activity.months} />{/if}
				<div class="mt-5 overflow-x-auto">
					<table class="w-full text-sm">
						<thead class="border-b border-stone-200 text-left text-stone-600">
							<tr>
								<th class="py-2 font-medium">Valor</th>
								<th class="py-2 pl-3 text-right font-medium">Bruto</th>
								<th class="py-2 pl-3 text-right font-medium">Retenido</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-stone-100">
							{#each activity.payers as { name, gross, withheld }, i (i)}
								<tr>
									<td class="py-1.5">{name}</td>
									<td class="py-1.5 pl-3 text-right tabular-nums">{formatEur(gross)}</td>
									<td class="py-1.5 pl-3 text-right tabular-nums">{formatEur(withheld)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/if}

		{#each data.accounts as { name, steps, timeWeightedReturn }, i (i)}
			<section class="card min-w-0" aria-labelledby="h-account-{i}">
				<h2 id="h-account-{i}" class="font-semibold">Evolución de la cuenta en {name}</h2>
				{#if timeWeightedReturn !== undefined}
					<p class="mt-1 text-sm text-stone-600">
						Rentabilidad del periodo según el broker:
						<span class="font-medium text-stone-900">{signed(timeWeightedReturn, formatPercent)}</span>, sin contar el efecto
						de tus ingresos y retiradas.
					</p>
				{/if}
				{#if steps.length}
					<div class="mt-4"><BarList items={waterfall(steps)} /></div>
					<p class="hint mt-4">Es el valor de toda la cuenta: incluye efectivo y derivados.</p>
				{/if}
			</section>
		{/each}

		{#if session.previous && data.changes.length}
			<section class="card min-w-0" aria-labelledby="h-changes">
				<h2 id="h-changes" class="font-semibold">Cambios desde el 720 de {session.previous.year}</h2>
				<p class="hint mb-4">
					{data.changes.length > TOP ? `Los ${TOP} mayores. ` : ''}Diferencia de valor. Incluye compras y ventas, no solo la
					evolución del precio.
				</p>
				<BarList
					items={data.changes.slice(0, TOP).map(({ name, before, now }) => ({
						label: name,
						value: now - before,
						text: signed(now - before, formatWholeEur),
						note: before === 0 ? 'Nuevo' : now === 0 ? 'Vendido' : signed((now - before) / before, formatPercent)
					}))}
				/>
			</section>
		{/if}
	</div>

	<section class="mt-10" aria-labelledby="h-table">
		<h2 id="h-table" class="mb-3 text-lg font-semibold">Todos los valores</h2>
		<div class="relative overflow-x-auto rounded-lg border border-stone-200 bg-white">
			<table class="w-full min-w-[720px] text-sm">
				<thead class="border-b border-stone-200 text-right text-stone-600">
					<tr>
						<th class="px-4 py-2.5 text-left font-medium">Valor</th>
						<th class="px-3 py-2.5 font-medium">Peso</th>
						<th class="px-3 py-2.5 font-medium">Valor en euros</th>
						<th class="px-3 py-2.5 font-medium">Coste</th>
						<th class="px-3 py-2.5 font-medium">Plusvalía</th>
						<th class="px-4 py-2.5 font-medium">Dividendos</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-stone-100 text-right tabular-nums">
					{#each data.holdings as h, i (i)}
						<tr>
							<td class="px-4 py-2 text-left">
								<span class="font-medium">{h.name}</span>
								<span class="block text-xs text-stone-600">{h.isin || 'Sin ISIN'}</span>
							</td>
							<td class="px-3 py-2">{formatPercent(h.weight)}</td>
							<td class="px-3 py-2">{formatEur(h.value)}</td>
							<td class="px-3 py-2">{h.cost === undefined ? '–' : formatEur(h.cost)}</td>
							<td class="px-3 py-2">{h.gain === undefined ? '–' : signed(h.gain, formatEur)}</td>
							<td class="px-4 py-2">{activity ? formatEur(h.dividends) : '–'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<div class="mt-6 max-w-3xl space-y-1 text-sm text-stone-600">
		{#each data.gaps as gap (gap)}<p>{gap}</p>{/each}
		<p>
			Todo se convierte a euros al cambio de 31 de diciembre, también los dividendos y las ventas. Es orientativo: no uses
			estas cifras para la declaración de la renta.
		</p>
	</div>
{/if}

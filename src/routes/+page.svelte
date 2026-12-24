<script lang="ts">
	import { brokerName, decodeFile, parseStatement } from '#lib/brokers/index.ts';
	import { toGenericCsv } from '#lib/brokers/generic.ts';
	import AssetTable from '#lib/components/AssetTable.svelte';
	import CountrySelect from '#lib/components/CountrySelect.svelte';
	import DeclarantForm from '#lib/components/DeclarantForm.svelte';
	import FileDrop from '#lib/components/FileDrop.svelte';
	import { download, formatEur } from '#lib/components/format.ts';
	import { build720File } from '#lib/modelo720/build.ts';
	import { assemble, PREVIOUS_ID, type Declarant, type Rates, type Source } from '#lib/modelo720/declaration.ts';
	import { compare, is720File, parsePrevious, validatePrevious, type PreviousDeclaration } from '#lib/modelo720/previous.ts';
	import { DECLARATION_THRESHOLD, totalEur, validate, type Issue } from '#lib/modelo720/validate.ts';

	interface LoadedFile extends Source {
		filename: string;
		text: string;
	}

	let declarant = $state<Declarant>({
		year: new Date().getFullYear() - 1,
		nif: '',
		name: '',
		phone: '',
		submission: 'normal',
		previousId: '',
		condition: 1,
		conditionDetail: '',
		participation: 100
	});
	let sources = $state<LoadedFile[]>([]);
	let rates = $state<Rates>({});
	let loadErrors = $state<string[]>([]);
	let previous = $state<PreviousDeclaration & { filename: string }>();
	let onlyExtinguished = $state(false);

	/** Todo lo que se muestra en la tabla. */
	const full = $derived(assemble(declarant, sources, rates, previous));
	const comparison = $derived(previous && compare(previous, full.assets));
	/** Lo que va al fichero. */
	const declaration = $derived(
		onlyExtinguished && comparison?.duty === 'extinguished'
			? { ...full, assets: full.assets.filter((a) => a.origin === 'C') }
			: full
	);
	const issues = $derived([
		...validate(declaration),
		...(previous ? validatePrevious(previous, declarant, declaration.assets) : [])
	]);
	const lists = $derived([
		...sources.map((s) => ({ id: s.id, positions: s.statement.positions })),
		...(previous ? [{ id: PREVIOUS_ID, positions: previous.holdings }] : [])
	]);
	const errors = $derived(group(issues.filter((i) => i.level === 'error')));
	const warnings = $derived(group(issues.filter((i) => i.level === 'warning')));
	const total = $derived(totalEur(full.assets.filter((a) => a.origin !== 'C')));
	const currencies = $derived(
		[...new Set(full.assets.map((a) => a.currency))].filter((c) => c && c !== 'EUR').sort()
	);

	/** Junta el mismo aviso de varios valores en una sola línea. */
	function group(list: Issue[]) {
		const groups = new Map<string, string[]>();
		for (const issue of list) {
			const names = groups.get(issue.message) ?? [];
			if (issue.assetName) names.push(issue.assetName);
			groups.set(issue.message, names);
		}
		return [...groups].map(([message, names]) => ({
			message,
			scope: names.length > 1 ? `${names.length} valores` : names[0]
		}));
	}

	async function load(files: File[]) {
		loadErrors = [];
		for (const file of files) {
			try {
				const text = decodeFile(await file.arrayBuffer());
				if (is720File(text)) {
					loadPrevious(file.name, text);
					continue;
				}
				if (sources.some((s) => s.text === text)) throw new Error('Este extracto ya está cargado.');
				const statement = parseStatement(text);

				for (const [currency, rate] of Object.entries(statement.unitsPerEur)) {
					const current = rates[currency];
					if (!current) rates[currency] = Number(rate.toPrecision(6));
					else if (Math.abs(current / rate - 1) > 0.01) {
						statement.notices.push(
							`Este extracto usa otro cambio de ${currency} (${rate.toPrecision(5)}). Se mantiene ${current}.`
						);
					}
				}
				if (!sources.length && statement.asOf?.endsWith('-12-31')) declarant.year = Number(statement.asOf.slice(0, 4));
				if (!declarant.name && statement.holder) declarant.name = statement.holder;

				sources.push({
					id: crypto.randomUUID(),
					filename: file.name,
					text,
					statement,
					custodyCountry: statement.custodyCountry ?? ''
				});
			} catch (e) {
				loadErrors.push(`${file.name}: ${(e as Error).message}`);
			}
		}
	}

	function loadPrevious(filename: string, text: string) {
		const loaded = parsePrevious(text);
		previous = { ...loaded, filename };
		declarant.nif ||= loaded.nif;
		// El nombre del 720 ya va con los apellidos delante; el del extracto, normalmente no.
		if (!declarant.name || sources.some((s) => s.statement.holder === declarant.name)) declarant.name = loaded.name;
		// La versión antigua de esta web ponía siempre 666666666.
		if (!declarant.phone && /^[1-9]\d{8}$/.test(loaded.phone) && loaded.phone !== '666666666') declarant.phone = loaded.phone;
	}

	function removeSource(id: string) {
		sources = sources.filter((s) => s.id !== id);
		const used = new Set(sources.flatMap((s) => s.statement.positions.map((p) => p.currency)));
		for (const currency of Object.keys(rates)) if (!used.has(currency)) delete rates[currency];
	}

	function download720() {
		download(`modelo-720-${declarant.year}.720`, build720File(declaration), 'application/octet-stream');
	}

	function exportCsv() {
		const positions = lists.flatMap((list) =>
			list.positions.filter((_, index) => full.assets.some((a) => a.id === `${list.id}:${index}`))
		);
		download(`cartera-720-${declarant.year}.csv`, toGenericCsv(positions, rates), 'text/csv');
	}
</script>

<svelte:head>
	<title>Generador del modelo 720 para Interactive Brokers y DEGIRO</title>
	<meta
		name="description"
		content="Genera el fichero del modelo 720 a partir de los extractos de Interactive Brokers, DEGIRO u otros brokers. Los extractos se procesan en tu navegador."
	/>
</svelte:head>

<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Genera el fichero del modelo 720</h1>
<p class="mt-2 max-w-2xl text-stone-700">
	Carga los extractos de tus brokers a 31 de diciembre, revisa los datos y descarga el fichero para presentarlo en la
	AEAT. Los extractos se leen en tu navegador y no se envían a ningún servidor.
</p>

<div class="mt-8 grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_19rem]">
	<div class="min-w-0 space-y-10">
		<section aria-labelledby="h-files">
			<h2 id="h-files" class="mb-3 text-lg font-semibold">Extractos</h2>
			<FileDrop onfiles={load} />

			{#each loadErrors as message (message)}
				<p role="alert" class="mt-3 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{message}</p>
			{/each}

			{#each sources as source (source.id)}
				<div class="card mt-3">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-medium">{brokerName(source.statement.broker)}</p>
							<p class="text-sm break-all text-stone-600">
								{source.filename} · {source.statement.positions.length} valores
							</p>
						</div>
						<button type="button" class="link text-sm" onclick={() => removeSource(source.id)}>Quitar</button>
					</div>
					<div class="mt-3 max-w-sm">
						<label class="label" for="custody-{source.id}">País donde están depositados los valores</label>
						<CountrySelect
							id="custody-{source.id}"
							bind:value={() => source.custodyCountry, (v) => (source.custodyCountry = v ?? '')}
						/>
					</div>
					{#if source.statement.asOf && source.statement.asOf !== `${declarant.year}-12-31`}
						<p class="mt-3 text-sm text-amber-800">
							El extracto es de {source.statement.asOf}, no del 31 de diciembre de {declarant.year}.
						</p>
					{/if}
					{#if source.statement.notices.length}
						<ul class="mt-3 list-disc space-y-1 pl-5 text-sm text-stone-600">
							{#each source.statement.notices as notice, i (i)}<li>{notice}</li>{/each}
						</ul>
					{/if}
				</div>
			{/each}
		</section>

		<section aria-labelledby="h-previous">
			<h2 id="h-previous" class="mb-1 text-lg font-semibold">720 anterior</h2>
			{#if previous}
				<div class="card mt-3">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-medium">Ejercicio {previous.year}: {formatEur(previous.total)} en valores y fondos</p>
							<p class="text-sm break-all text-stone-600">{previous.filename}</p>
						</div>
						<button type="button" class="link text-sm" onclick={() => (previous = undefined)}>Quitar</button>
					</div>
					<ul class="mt-3 list-disc space-y-1 pl-5 text-sm text-stone-600">
						{#if comparison?.extinguished}
							<li>
								{sources.length
									? 'Lo que no aparece en tus extractos se marca como extinguido. Comprueba que has cargado todos tus brokers.'
									: 'Aún no has cargado extractos, así que todo aparece como extinguido.'}
							</li>
						{/if}
						{#each previous.notices as notice (notice)}<li>{notice}</li>{/each}
					</ul>
				</div>
			{:else}
				<p class="max-w-2xl text-sm text-stone-600">
					Si ya presentaste el 720, carga el último fichero .720. Sirve para marcar lo ya declarado, encontrar lo que has
					vendido y saber si tienes que volver a presentarlo.
				</p>
				<label class="btn mt-3 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent relative">
					Cargar 720 anterior
					<input
						type="file"
						class="sr-only"
						onchange={(e) => {
							load([...(e.currentTarget.files ?? [])]);
							e.currentTarget.value = '';
						}}
					/>
				</label>
			{/if}
		</section>

		{#if full.assets.length}
			{#if currencies.length}
				<section aria-labelledby="h-rates">
					<h2 id="h-rates" class="text-lg font-semibold">Tipos de cambio</h2>
					<p class="mt-1 mb-3 text-sm text-stone-600">
						Unidades por 1 euro a 31 de diciembre. Se calculan a partir del extracto; puedes poner los del BCE.
					</p>
					<div class="flex flex-wrap gap-4">
						{#each currencies as currency (currency)}
							<div class="w-36">
								<label class="label" for="rate-{currency}">1 EUR en {currency}</label>
								<input id="rate-{currency}" class="input tabular-nums" type="number" min="0" step="any" bind:value={rates[currency]} />
							</div>
						{/each}
					</div>
				</section>
			{/if}

			<section aria-labelledby="h-assets">
				<div class="mb-3 flex flex-wrap items-center justify-between gap-3">
					<h2 id="h-assets" class="text-lg font-semibold">Valores</h2>
					<button type="button" class="link text-sm" onclick={exportCsv}>Exportar a CSV</button>
				</div>
				<AssetTable {lists} {issues} assets={full.assets} />
			</section>
		{/if}

		<section aria-labelledby="h-declarant">
			<h2 id="h-declarant" class="mb-3 text-lg font-semibold">Declarante</h2>
			<div class="card"><DeclarantForm bind:declarant /></div>
		</section>
	</div>

	<aside class="card xl:sticky xl:top-6" aria-labelledby="h-summary">
		<h2 id="h-summary" class="text-sm font-medium text-stone-600">Total a 31 de diciembre de {declarant.year}</h2>
		<p class="mt-1 text-2xl font-semibold tabular-nums">{formatEur(total)}</p>
		{#if previous && comparison}
			<div class="mt-3 border-t border-stone-200 pt-3 text-sm">
				{#if comparison.duty === 'incomplete'}
					<p>Faltan importes para compararlo con el 720 de {previous.year}.</p>
				{:else}
					<p class="text-stone-600">
						{comparison.increase < 0 ? 'Baja' : 'Sube'}
						<span class="font-medium tabular-nums">{formatEur(Math.abs(comparison.increase))}</span>
						respecto al 720 de {previous.year}.
					</p>
					<p class="mt-2 font-medium">
						{#if comparison.duty === 'all'}
							Sube más de 20.000 €: tienes que declarar todos los valores.
						{:else if comparison.duty === 'extinguished'}
							Solo es obligatorio declarar lo extinguido ({comparison.extinguished}).
						{:else}
							No tienes que volver a presentarlo por estos valores.
						{/if}
					</p>
					{#if comparison.duty === 'extinguished'}
						<label class="mt-2 flex items-start gap-2">
							<input type="checkbox" class="mt-0.5 size-4 accent-accent" bind:checked={onlyExtinguished} />
							Incluir en el fichero solo lo extinguido
						</label>
					{/if}
				{/if}
				<a class="link mt-2 inline-block" href="/ayuda#anterior">Cómo se calcula</a>
			</div>
		{:else if sources.length}
			<p class="mt-1 text-sm text-stone-600">
				{total > DECLARATION_THRESHOLD ? 'Supera' : 'No supera'} los 50.000 € a partir de los que hay que declarar valores,
				fondos y seguros en conjunto. <a class="link" href="/ayuda#obligacion">Más detalles</a>
			</p>
		{/if}

		<button type="button" class="btn btn-primary mt-5 w-full" disabled={errors.length > 0} onclick={download720}>
			Descargar fichero 720
		</button>

		{#if errors.length}
			<h3 class="mt-5 text-sm font-semibold">Falta por completar</h3>
			<ul class="mt-2 space-y-1.5 text-sm">
				{#each errors as { message, scope } (message)}
					<li>{message} {#if scope}<span class="text-stone-600">({scope})</span>{/if}</li>
				{/each}
			</ul>
		{/if}
		{#if warnings.length}
			<h3 class="mt-5 text-sm font-semibold text-amber-800">Conviene revisar</h3>
			<ul class="mt-2 space-y-1.5 text-sm">
				{#each warnings as { message, scope } (message)}
					<li>{message} {#if scope}<span class="text-stone-600">({scope})</span>{/if}</li>
				{/each}
			</ul>
		{/if}
	</aside>
</div>

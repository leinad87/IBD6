<script lang="ts">
	import type { Origin, Position } from '#lib/core/types.ts';
	import { splitPosition, type DeclaredAsset } from '#lib/modelo720/declaration.ts';
	import type { Issue } from '#lib/modelo720/validate.ts';
	import CountrySelect from './CountrySelect.svelte';
	import InfoTip from './InfoTip.svelte';
	import { formatEur, formatNumber } from './format.ts';

	interface Props {
		/** Listas editables. El `id` de cada fila es `lista:índice`, igual que en `assemble`. */
		lists: { id: string; positions: Position[] }[];
		/** Las posiciones que no estén aquí no se muestran. */
		assets: DeclaredAsset[];
		issues: Issue[];
		/** Hay un 720 anterior con el que deducir el origen. */
		hasPrevious: boolean;
	}
	let { lists, assets, issues, hasPrevious }: Props = $props();

	let openId = $state<string>();
	let splitQuantity = $state<number | null>(null);
	let splitError = $state('');

	const rows = $derived(
		lists.flatMap((list) =>
			list.positions.flatMap((position, index) => {
				const id = `${list.id}:${index}`;
				const asset = assets.find((a) => a.id === id);
				if (!asset) return [];
				const errors = issues.filter((i) => i.assetId === id && i.level === 'error');
				return [{ id, index, position, list: list.positions, asset, errors }];
			})
		)
	);

	/** Los extinguidos no se cambian en bloque: cada uno necesita su fecha y su valor. */
	const bulkRows = $derived(rows.filter((r) => r.asset.origin !== 'C'));
	const bulkOrigin = $derived.by(() => {
		if (hasPrevious && bulkRows.every((r) => !r.position.origin)) return 'auto';
		const origins = new Set(bulkRows.map((r) => r.asset.origin));
		return origins.size === 1 ? [...origins][0]! : 'mixed';
	});

	function setAllOrigins(value: string) {
		for (const { position } of bulkRows) position.origin = value === 'auto' ? undefined : (value as Origin);
	}

	function toggle(id: string) {
		openId = openId === id ? undefined : id;
		splitQuantity = null;
		splitError = '';
	}

	function split(list: Position[], index: number) {
		try {
			list.splice(index, 1, ...splitPosition(list[index], splitQuantity ?? 0));
			splitQuantity = null;
			splitError = '';
		} catch (e) {
			splitError = (e as Error).message;
		}
	}

	function remove(list: Position[], index: number) {
		list.splice(index, 1);
		openId = undefined;
	}
</script>

{#if bulkRows.length > 1}
	<div class="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
		<label for="bulk-origin" class="text-stone-700">Origen de todos los valores</label>
		<select id="bulk-origin" class="input-sm" bind:value={() => bulkOrigin, setAllOrigins}>
			{#if bulkOrigin === 'mixed'}<option value="mixed" disabled>Varios</option>{/if}
			{#if hasPrevious}<option value="auto">Según el 720 anterior</option>{/if}
			<option value="A">Nuevo</option>
			<option value="M">Ya declarado</option>
		</select>
		{#if rows.length > bulkRows.length}<span class="text-stone-600">No cambia los extinguidos.</span>{/if}
	</div>
{/if}

<div class="relative overflow-x-auto rounded-lg border border-stone-200 bg-white">
	<table class="w-full min-w-[820px] text-sm">
		<thead class="border-b border-stone-200 text-left text-stone-600">
			<tr>
				<th class="px-4 py-2.5 font-medium">Valor</th>
				<th class="px-2 py-2.5 font-medium">Tipo</th>
				<th class="px-2 py-2.5 text-right font-medium">Títulos</th>
				<th class="px-2 py-2.5 text-right font-medium">Valor en euros</th>
				<th class="px-2 py-2.5 font-medium whitespace-nowrap">
					Adquisición
					<InfoTip label="Qué pasa si no pongo la fecha de adquisición">
						<p>Es la fecha en que compraste el valor.</p>
						<p>
							Si la dejas vacía, puedes descargar el fichero igualmente, pero el campo va a ceros. La norma del 720 pide esta
							fecha, así que conviene ponerla.
						</p>
						<p>Si compraste en varias fechas, separa cada compra desde Editar.</p>
					</InfoTip>
				</th>
				<th class="px-2 py-2.5 font-medium">Origen</th>
				<th class="px-4 py-2.5"><span class="sr-only">Acciones</span></th>
			</tr>
		</thead>
		<tbody class="divide-y divide-stone-100">
			{#each rows as { id, index, position, list, asset, errors } (id)}
				<tr class={errors.length ? 'bg-red-50' : ''}>
					<td class="px-4 py-2">
						<span class="font-medium">{position.description || 'Sin nombre'}</span>
						<span class="block text-xs text-stone-600">{position.isin || 'Sin ISIN'}</span>
					</td>
					<td class="px-2 py-2">
						<select class="input-sm" aria-label="Tipo de {position.description}" bind:value={position.kind}>
							<option value="stock">Acción</option>
							<option value="fund">Fondo o ETF</option>
							<option value="bond">Bono, ETC</option>
						</select>
					</td>
					<td class="px-2 py-2 text-right tabular-nums">{formatNumber(position.quantity)}</td>
					<td class="px-2 py-2 text-right tabular-nums">
						{#if asset.valueEur === null}Falta cambio{:else if Number.isFinite(position.value)}{formatEur(asset.valueEur)}{:else}Sin valor{/if}
						{#if position.currency !== 'EUR'}
							<span class="block text-xs text-stone-600">{formatNumber(position.value)} {position.currency}</span>
						{/if}
					</td>
					<td class="px-2 py-2">
						<input
							class="input-sm"
							type="date"
							aria-label="Fecha de adquisición de {position.description}"
							bind:value={() => position.acquisitionDate ?? '', (v) => (position.acquisitionDate = v || undefined)}
						/>
					</td>
					<td class="px-2 py-2">
						<select
							class="input-sm"
							aria-label="Origen de {position.description}"
							bind:value={() => asset.origin ?? 'A', (v) => (position.origin = v)}
						>
							<option value="A">Nuevo</option>
							<option value="M">Ya declarado</option>
							<option value="C">Extinguido</option>
						</select>
					</td>
					<td class="px-4 py-2 text-right">
						<button type="button" class="link" aria-expanded={openId === id} onclick={() => toggle(id)}>
							{openId === id ? 'Cerrar' : 'Editar'}
						</button>
					</td>
				</tr>
				{#if asset.origin === 'C' || openId === id || errors.length}
					<tr class={errors.length ? 'bg-red-50' : 'bg-stone-50'}>
						<td colspan="7" class="px-4 pt-1 pb-4">
							{#each errors as issue (issue.message)}
								<p class="text-red-800">{issue.message}</p>
							{/each}
							{#if asset.origin === 'C'}
								<label class="mt-2 inline-block text-stone-700">
									Fecha de extinción
									<input
										class="input-sm ml-2"
										type="date"
										bind:value={() => position.extinctionDate ?? '', (v) => (position.extinctionDate = v || undefined)}
									/>
								</label>
								<label class="mt-2 ml-4 inline-block text-stone-700">
									Valor ese día ({position.currency})
									<input class="input-sm ml-2 w-32 tabular-nums" type="number" min="0" step="any" bind:value={position.value} />
								</label>
								<p class="hint">
									Pon el valor de todos los títulos el día en que dejaste de ser titular.
									{#if 'declaredValue' in position}En el 720 anterior declaraste {formatEur(position.declaredValue as number)}.{/if}
								</p>
							{/if}
							{#if openId === id}
								<div class="mt-3 grid grid-cols-6 gap-3">
									<label class="col-span-4"><span class="label">Nombre de la entidad</span><input class="input" maxlength="60" bind:value={position.description} /></label>
									<label class="col-span-2">
										<span class="label">ISIN</span>
										<input
											class="input"
											maxlength="12"
											bind:value={() => position.isin, (v) => (position.isin = v.toUpperCase().trim())}
										/>
									</label>
									<label class="col-span-1"><span class="label">Títulos</span><input class="input" type="number" step="any" bind:value={position.quantity} /></label>
									<label class="col-span-2"><span class="label">Valor ({position.currency})</span><input class="input" type="number" step="any" bind:value={position.value} /></label>
									<label class="col-span-3">
										<span class="label">País del emisor</span>
										<CountrySelect bind:value={position.issuerCountry} empty="Según el ISIN" />
									</label>
								</div>
								<div class="mt-4 flex flex-wrap items-end justify-between gap-3">
									<div>
										<label class="label" for="split-{id}">Títulos comprados en otra fecha</label>
										<div class="flex gap-2">
											<input id="split-{id}" class="input w-32" type="number" step="any" bind:value={splitQuantity} />
											<button type="button" class="btn" onclick={() => split(list, index)}>Separar compra</button>
										</div>
										{#if splitError}<p class="mt-1 text-xs text-red-700" role="alert">{splitError}</p>{/if}
									</div>
									<button type="button" class="btn text-red-700" onclick={() => remove(list, index)}>Quitar valor</button>
								</div>
							{/if}
						</td>
					</tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>

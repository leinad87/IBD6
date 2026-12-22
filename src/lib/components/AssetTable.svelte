<script lang="ts">
	import type { Position } from '#lib/core/types.ts';
	import { splitPosition, type DeclaredAsset, type Source } from '#lib/modelo720/declaration.ts';
	import type { Issue } from '#lib/modelo720/validate.ts';
	import CountrySelect from './CountrySelect.svelte';
	import { formatEur, formatNumber } from './format.ts';

	interface Props {
		sources: Source[];
		assets: DeclaredAsset[];
		issues: Issue[];
	}
	let { sources = $bindable(), assets, issues }: Props = $props();

	let openId = $state<string>();
	let splitQuantity = $state<number | null>(null);
	let splitError = $state('');

	const rows = $derived(
		sources.flatMap((source) =>
			source.statement.positions.map((position, index) => {
				const id = `${source.id}:${index}`;
				return {
					id,
					index,
					position,
					list: source.statement.positions,
					asset: assets.find((a) => a.id === id),
					errors: issues.filter((i) => i.assetId === id && i.level === 'error')
				};
			})
		)
	);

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

<div class="relative overflow-x-auto rounded-lg border border-stone-200 bg-white">
	<table class="w-full min-w-[820px] text-sm">
		<thead class="border-b border-stone-200 text-left text-stone-600">
			<tr>
				<th class="px-4 py-2.5 font-medium">Valor</th>
				<th class="px-2 py-2.5 font-medium">Tipo</th>
				<th class="px-2 py-2.5 text-right font-medium">Títulos</th>
				<th class="px-2 py-2.5 text-right font-medium">Valor en euros</th>
				<th class="px-2 py-2.5 font-medium">Adquisición</th>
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
						{asset?.valueEur == null ? 'Falta cambio' : formatEur(asset.valueEur)}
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
							bind:value={() => position.origin ?? 'A', (v) => (position.origin = v)}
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
				{#if position.origin === 'C' || openId === id || errors.length}
					<tr class={errors.length ? 'bg-red-50' : 'bg-stone-50'}>
						<td colspan="7" class="px-4 pt-1 pb-4">
							{#each errors as issue (issue.message)}
								<p class="text-red-800">{issue.message}</p>
							{/each}
							{#if position.origin === 'C'}
								<label class="mt-2 inline-block text-stone-700">
									Fecha de extinción
									<input
										class="input-sm ml-2"
										type="date"
										bind:value={() => position.extinctionDate ?? '', (v) => (position.extinctionDate = v || undefined)}
									/>
								</label>
								<p class="hint">El valor debe ser el del día en que dejaste de ser titular.</p>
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

<script lang="ts">
	import type { Declarant } from '#lib/modelo720/declaration.ts';
	import { isValidNif } from '#lib/core/identifiers.ts';

	let { declarant = $bindable() }: { declarant: Declarant } = $props();
	const id = $props.id();

	const CONDITIONS = [
		'Titular',
		'Representante',
		'Autorizado',
		'Beneficiario',
		'Usufructuario',
		'Tomador',
		'Con poder de disposición',
		'Otra forma de titularidad real'
	];
	const nifError = $derived(declarant.nif.length >= 9 && !isValidNif(declarant.nif));
</script>

<div class="grid gap-4 sm:grid-cols-6">
	<div class="sm:col-span-2">
		<label class="label" for="{id}-year">Ejercicio</label>
		<input id="{id}-year" class="input" type="number" min="2012" max="2100" bind:value={declarant.year} />
	</div>
	<div class="sm:col-span-2">
		<label class="label" for="{id}-nif">NIF</label>
		<input
			id="{id}-nif"
			class="input uppercase"
			autocomplete="off"
			placeholder="12345678Z"
			aria-invalid={nifError}
			aria-describedby={nifError ? `${id}-nif-error` : undefined}
			bind:value={declarant.nif}
		/>
		{#if nifError}<p id="{id}-nif-error" class="mt-1 text-xs text-red-700">Los números y la letra no cuadran.</p>{/if}
	</div>
	<div class="sm:col-span-2">
		<label class="label" for="{id}-phone">Teléfono</label>
		<input id="{id}-phone" class="input" type="tel" autocomplete="tel-national" placeholder="600000000" bind:value={declarant.phone} />
	</div>
	<div class="sm:col-span-6">
		<label class="label" for="{id}-name">Apellidos y nombre</label>
		<input id="{id}-name" class="input" autocomplete="off" placeholder="García López Ana" bind:value={declarant.name} />
		<p class="hint">Primero los apellidos, como pide la AEAT. Los extractos suelen traerlo al revés.</p>
	</div>
	<div class="sm:col-span-4">
		<label class="label" for="{id}-condition">Condición del declarante</label>
		<select id="{id}-condition" class="input" bind:value={declarant.condition}>
			{#each CONDITIONS as name, i (name)}<option value={i + 1}>{name}</option>{/each}
		</select>
	</div>
	<div class="sm:col-span-2">
		<label class="label" for="{id}-participation">Participación (%)</label>
		<input id="{id}-participation" class="input" type="number" min="0" max="100" step="0.01" bind:value={declarant.participation} />
	</div>
	{#if declarant.condition === 8}
		<div class="sm:col-span-6">
			<label class="label" for="{id}-detail">Tipo de titularidad real</label>
			<input id="{id}-detail" class="input" maxlength="25" bind:value={declarant.conditionDetail} />
		</div>
	{/if}
	{#if declarant.participation < 100}
		<p class="text-sm text-stone-600 sm:col-span-6">
			En cuentas compartidas los importes se declaran completos, sin repartir. Cada titular presenta su propio 720.
		</p>
	{/if}
	<div class="sm:col-span-3">
		<label class="label" for="{id}-submission">Tipo de declaración</label>
		<select id="{id}-submission" class="input" bind:value={declarant.submission}>
			<option value="normal">Normal</option>
			<option value="complementaria">Complementaria (añade bienes omitidos)</option>
			<option value="sustitutiva">Sustitutiva (anula la anterior)</option>
		</select>
	</div>
	{#if declarant.submission !== 'normal'}
		<div class="sm:col-span-3">
			<label class="label" for="{id}-previous">Número de la declaración anterior</label>
			<input id="{id}-previous" class="input" inputmode="numeric" maxlength="13" placeholder="720…" bind:value={declarant.previousId} />
		</div>
	{/if}
</div>

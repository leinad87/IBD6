<script lang="ts">
	import { BROKERS } from '#lib/brokers/index.ts';
	import { GENERIC_TEMPLATE } from '#lib/brokers/generic.ts';
	import { download } from './format.ts';

	let { onfiles }: { onfiles: (files: File[]) => void } = $props();
	let dragging = $state(false);

	function drop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		onfiles([...(event.dataTransfer?.files ?? [])]);
	}

	function choose(event: Event & { currentTarget: HTMLInputElement }) {
		onfiles([...(event.currentTarget.files ?? [])]);
		event.currentTarget.value = ''; // permite volver a elegir el mismo fichero
	}
</script>

<label
	class={[
		'block cursor-pointer rounded-lg border-2 border-dashed p-8 text-center focus-within:border-accent',
		dragging ? 'border-accent bg-emerald-50' : 'border-stone-300 bg-white hover:border-stone-400'
	]}
	ondragover={(e) => {
		e.preventDefault();
		dragging = true;
	}}
	ondragleave={() => (dragging = false)}
	ondrop={drop}
>
	<span class="block font-medium">Arrastra aquí los extractos o <span class="link">elige los ficheros</span></span>
	<span class="mt-1 block text-sm text-stone-600">Puedes combinar varios brokers y añadir el .720 del año pasado. El formato se reconoce solo.</span>
	<input type="file" accept=".csv,.720,text/csv" multiple class="sr-only" onchange={choose} />
</label>

<ul class="mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
	{#each BROKERS as broker (broker.id)}
		<li>
			<span class="font-medium">{broker.name}</span>
			<span class="block text-stone-600">{broker.hint}</span>
			{#if broker.id === 'generic'}
				<button type="button" class="link" onclick={() => download('plantilla-720.csv', GENERIC_TEMPLATE, 'text/csv')}>
					Descargar plantilla
				</button>
			{/if}
		</li>
	{/each}
</ul>

<script lang="ts">
	import countries from '#lib/data/countries.json';

	interface Props {
		value: string | undefined;
		id?: string;
		class?: string;
		empty?: string;
	}
	let { value = $bindable(), id, class: className = 'input', empty = 'Elige un país' }: Props = $props();

	const short = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text);
</script>

<select {id} class={className} bind:value={() => value ?? '', (v) => (value = v || undefined)}>
	<option value="">{empty}</option>
	{#each countries as country (country.code)}
		<option value={country.code}>{short(country.text)}</option>
	{/each}
</select>

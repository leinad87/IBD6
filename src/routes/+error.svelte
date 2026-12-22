<script lang="ts">
	import { page } from '$app/state';
</script>

<h1 class="text-2xl font-semibold">{page.status === 404 ? 'Esta página no existe' : 'Algo ha fallado'}</h1>
<p class="mt-2"><a class="link" href="/">Volver al generador</a></p>

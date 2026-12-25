import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Todo es estático: no hay servidor. 404.html es la página de error de Netlify.
			adapter: adapter({ fallback: '404.html' })
		})
	],
	test: {
		environment: 'node',
		include: ['tests/**/*.test.ts'],
		expect: { requireAssertions: true }
	}
});

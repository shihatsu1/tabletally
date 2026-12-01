import { svelte } from '@sveltejs/vite-plugin-svelte';
import { configDefaults, defineConfig } from 'vitest/config';

// Normal unit tests. The long randomized suites in test/stress run with `npm run stress` (vitest.stress.config.ts).
export default defineConfig({
  plugins: [svelte()],
  test: { exclude: [...configDefaults.exclude, 'test/stress/**'] },
});

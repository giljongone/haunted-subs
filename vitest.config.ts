// Unit, property and integration tests run in Node (docs/09). Kept separate from
// vite.config.ts because vitest 2.x bundles its own vite major.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

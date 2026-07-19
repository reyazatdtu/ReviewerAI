import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'src/tests/**',
        'node_modules/**',
        'eslint.config.js',
        'vitest.config.js',
        'src/server.js'
      ]
    }
  }
});

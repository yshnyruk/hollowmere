import { defineConfig } from 'vite';

// Relative base so the build works from any folder or repository sub-path.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/unit/**/*.test.js'] },
});

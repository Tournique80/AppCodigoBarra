import { defineConfig } from 'vite';

export default defineConfig({
  base: '/AppCodigoBarra/',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js']
  }
});

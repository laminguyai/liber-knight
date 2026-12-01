import { defineConfig } from 'vite';

export default defineConfig({
  base: '/liber-knight/',
  server: {
    host: '127.0.0.1',
    port: 5176,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4176,
    strictPort: true,
  },
});

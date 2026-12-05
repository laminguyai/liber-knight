import { defineConfig } from 'vite';

export default defineConfig({
  base: '/liber-knight/',
  build: {
    minify: false,
    rollupOptions: {
      input: {
        index: new URL('./index.html', import.meta.url).pathname,
        showcase: new URL('./showcase.html', import.meta.url).pathname,
        poses: new URL('./poses.html', import.meta.url).pathname,
        assembly: new URL('./assembly.html', import.meta.url).pathname,
        'showcase-v2': new URL('./showcase-v2.html', import.meta.url).pathname,
      },
    },
  },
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

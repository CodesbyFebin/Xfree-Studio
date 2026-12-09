import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Served at https://xfree.in/studio/ — assets and prerendered pages live under this base.
  base: '/studio/',
  plugins: [react()],
  server: {
    proxy: {
      '/health': 'http://127.0.0.1:8080',
      '/v1': 'http://127.0.0.1:8080',
    }
  }
});

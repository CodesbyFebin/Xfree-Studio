import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.XFREE_WEB_SUBPATH === '1' ? '/studio/' : '/',
  plugins: [react()],
  server: {
    proxy: {
      '/health': 'http://127.0.0.1:8080',
      '/v1': 'http://127.0.0.1:8080',
    }
  }
});

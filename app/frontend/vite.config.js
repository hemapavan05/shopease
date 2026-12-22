import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/products': 'http://localhost:3001',
      '/api/users': 'http://localhost:3002',
      '/api/orders': 'http://localhost:3003',
    },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base so the app works both on GitHub Pages (/vocab-master/) and root domains (Vercel)
export default defineConfig({
  base: './',
  plugins: [react()],
});

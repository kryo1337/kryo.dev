import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { prerender } from './scripts/prerender';

export default defineConfig({
  appType: 'mpa',
  plugins: [tailwindcss(), react(), babel({ presets: [reactCompilerPreset()] }), prerender()],
  resolve: { tsconfigPaths: true },
  worker: { format: 'es' },
  build: { rolldownOptions: { input: ['index.html', 'world.html', '404.html'] } },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base повинен збігатися з назвою репозиторію на GitHub Pages
export default defineConfig({
  base: '/NonconformitiesRegister/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});

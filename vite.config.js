import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages "Deploy from a branch": se publica la carpeta /docs de la rama main.
// base './' = rutas relativas, funciona en https://<usuario>.github.io/<repo>/ sin
// importar el nombre del repo (no hay router, así que no hace falta base absoluta).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    // Safari 15+ (iPhone 13 trae iOS 15 o superior)
    target: ['es2020', 'safari15'],
    chunkSizeWarningLimit: 700, // el chunk del calendario (three.js) es grande pero diferido
    // three.js + el calendario quedan en un chunk aparte (import dinámico en
    // GardenEngine): solo se descargan después de que el jardín ya se ve.
  },
});

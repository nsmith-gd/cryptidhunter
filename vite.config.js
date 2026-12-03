import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Pages: the game (index.html), the L01 Cabbagetown tunnel tutorial / G01 gym (tunnel.html), and the
// creature lookdev gym (gyms/creature.html, #173).
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        tunnel: fileURLToPath(new URL('./tunnel.html', import.meta.url)),
        creatureGym: fileURLToPath(new URL('./gyms/creature.html', import.meta.url)),
        saveGym: fileURLToPath(new URL('./gyms/save.html', import.meta.url)),
        tunnelCreatureGym: fileURLToPath(new URL('./gyms/tunnel-creature.html', import.meta.url)),   // #189
      },
    },
  },
});

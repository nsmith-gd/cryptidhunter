import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Pages: the game (index.html), the L01 Cabbagetown tunnel tutorial / G01 gym (tunnel.html), and the
// creature lookdev gym (gyms/creature.html, #173), the Level 1 listening page (gyms/audio-l01.html, #183).
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        tunnel: fileURLToPath(new URL('./tunnel.html', import.meta.url)),
        developer: fileURLToPath(new URL('./developer.html', import.meta.url)),   // #221 the quick test and the gyms, off the title
        lookdev: fileURLToPath(new URL('./lookdev.html', import.meta.url)),   // #180 look-development scene
        creatureGym: fileURLToPath(new URL('./gyms/creature.html', import.meta.url)),
        audioL01: fileURLToPath(new URL('./gyms/audio-l01.html', import.meta.url)), // #183 listening page
        saveGym: fileURLToPath(new URL('./gyms/save.html', import.meta.url)),
        tunnelLookGym: fileURLToPath(new URL('./gyms/tunnel-look.html', import.meta.url)),   // #205
        tunnelCreatureGym: fileURLToPath(new URL('./gyms/tunnel-creature.html', import.meta.url)),   // #189
      },
    },
  },
});

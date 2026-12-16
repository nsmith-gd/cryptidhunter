import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

// #258 The build stamp shown in a corner of the game, its pause screen and the gyms: build number (commits), short
// commit and the build date, so a screenshot can be matched to a build.
const git = (c) => { try { return execSync(`git ${c}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const BUILD_STAMP = `build ${git('rev-list --count HEAD') || '?'} · ${git('rev-parse --short HEAD') || 'dev'} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;

// Pages: the game (index.html), the L01 Cabbagetown tunnel tutorial / G01 gym (tunnel.html), and the
// creature lookdev gym (gyms/creature.html, #173), the Level 1 listening page (gyms/audio-l01.html, #183).
export default defineConfig({
  define: { __BUILD_STAMP__: JSON.stringify(BUILD_STAMP) },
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
        apartmentGym: fileURLToPath(new URL('./gyms/apartment.html', import.meta.url)),   // #304 spare room greybox
        tunnelCreatureGym: fileURLToPath(new URL('./gyms/tunnel-creature.html', import.meta.url)),   // #189
        oroMedonteGym: fileURLToPath(new URL('./gyms/oro-medonte.html', import.meta.url)),   // #340 the Level 2 hill loop, live tuning
        oroWildlifeGym: fileURLToPath(new URL('./gyms/oro-wildlife.html', import.meta.url)),   // #439 the wildlife turntable
        igopogoGym: fileURLToPath(new URL('./gyms/igopogo.html', import.meta.url)),   // #451 Igopogo surfacing, shore noise, photo
      },
    },
  },
});

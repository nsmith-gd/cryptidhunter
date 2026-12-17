// Desktop playtest build: builds the game and wraps it with desktop/ (Electron) into a folder you can zip and
// send. Players unzip it and double-click "Cryptid Hunter" (.exe on Windows): no browser, no install, no server.
//
//   npm run package:win      -> release/CryptidHunter-win-x64.zip
//   npm run package:desktop  -> the same for this machine's own platform (for a quick local try)
//   node tools/package-desktop.mjs --platform=win32 --arch=x64 [--no-build] [--no-zip]
//
// Saves go to the player's app-data folder (Windows: %APPDATA%\Cryptid Hunter\saves), see desktop/main.cjs.
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, renameSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { packager } from '@electron/packager';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, dflt) => (process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? dflt);
const flag = (name) => process.argv.includes(`--${name}`);
const platform = arg('platform', process.platform);
const arch = arg('arch', process.arch);
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const electronVersion = createRequire(import.meta.url)('electron/package.json').version;
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit' });

if (!flag('no-build')) run('npx vite build');
if (!existsSync(join(root, 'dist/index.html'))) throw new Error('dist/ is missing: run the build first');

// Stage just what the app needs: the two desktop files and the built game.
const stage = join(root, 'release/.stage');
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(join(root, 'desktop/main.cjs'), join(stage, 'main.cjs'));
cpSync(join(root, 'desktop/preload.cjs'), join(stage, 'preload.cjs'));
cpSync(join(root, 'dist'), join(stage, 'game'), { recursive: true });
writeFileSync(join(stage, 'package.json'), JSON.stringify({
  name: 'cryptid-hunter', productName: 'Cryptid Hunter', version: pkg.version, main: 'main.cjs', private: true,
}, null, 2));

const [built] = await packager({
  dir: stage, out: join(root, 'release', `${platform}-${arch}`), overwrite: true, platform, arch, electronVersion,
  name: 'Cryptid Hunter', executableName: 'Cryptid Hunter', appVersion: pkg.version, asar: true, prune: false,
  appCopyright: 'Squido Studio', win32metadata: { CompanyName: 'Squido Studio', FileDescription: 'Cryptid Hunter', ProductName: 'Cryptid Hunter' },
});
rmSync(stage, { recursive: true, force: true });
// The folder players see after unzipping is just "Cryptid Hunter".
const out = join(root, 'release', `${platform}-${arch}`, 'Cryptid Hunter');
rmSync(out, { recursive: true, force: true });
renameSync(built, out);

// A short note next to the game for anyone who opens the folder.
writeFileSync(join(out, 'HOW TO PLAY.txt'), [
  'CRYPTID HUNTER (playtest build)',
  '',
  platform === 'win32' ? 'Double-click "Cryptid Hunter.exe".' : platform === 'darwin' ? 'Open "Cryptid Hunter.app".' : 'Run "Cryptid Hunter".',
  platform === 'win32' ? 'If Windows shows "Windows protected your PC", click "More info", then "Run anyway" (the build is not signed).' : '',
  '',
  'F11 toggles fullscreen. Esc releases the mouse and pauses.',
  'Your career saves by itself. It is kept in your user folder, not in this folder, so you can replace this',
  'folder with a newer build and Continue where you left off.',
  platform === 'win32' ? 'Save location: %APPDATA%\\Cryptid Hunter\\saves' : '',
  '',
].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\r\n'));

if (!flag('no-zip')) {
  const zipName = `CryptidHunter-${platform === 'win32' ? 'win' : platform === 'darwin' ? 'mac' : platform}-${arch}.zip`;
  const zip = join(root, 'release', zipName);
  rmSync(zip, { force: true });
  run(`zip -qr -9 -y "${zip}" "Cryptid Hunter"`, dirname(out));
  console.log(`\nPackaged: ${zip}`);
} else console.log(`\nPackaged: ${out}`);

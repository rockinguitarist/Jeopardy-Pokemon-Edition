// Builds the game and assembles a play-only package that runs on any Windows PC.
//   node scripts/package.mjs
// Output: release/Jeopardy Pokemon Edition/ and release/Jeopardy-Pokemon-Edition.zip
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const release = join(root, 'release');
const folder = join(release, 'Jeopardy Pokemon Edition');
const zip = join(release, 'Jeopardy-Pokemon-Edition.zip');

const run = (cmd, args, options = {}) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', ...options });
  if (r.status !== 0) {
    console.error(`\nFailed: ${cmd} ${args.join(' ')}`);
    process.exit(r.status ?? 1);
  }
};

// Refuse to ship bad data.
run('node', ['scripts/validate.mjs']);
run('npm', ['run', 'build']);

try {
  rmSync(folder, { recursive: true, force: true });
  rmSync(zip, { force: true });
} catch (err) {
  if (err.code === 'EPERM' || err.code === 'EBUSY') {
    console.error(
      '\nCould not replace the old package. The game is probably still running from it.\n' +
        'Close the black "Jeopardy: Pokemon Edition" window (and any Explorer window inside\n' +
        'the release folder), then run this again.',
    );
    process.exit(1);
  }
  throw err;
}
mkdirSync(folder, { recursive: true });
cpSync(join(root, 'dist'), join(folder, 'game'), { recursive: true });
for (const file of readdirSync(join(root, 'launcher'))) {
  cpSync(join(root, 'launcher', file), join(folder, file));
}

// Compress-Archive ships with Windows PowerShell.
run('powershell', [
  '-NoProfile',
  '-Command',
  `Compress-Archive -Path '${folder}' -DestinationPath '${zip}' -Force`,
]);

const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);
console.log(`\nPackage ready:\n  ${folder}\n  ${zip} (${existsSync(zip) ? mb(statSync(zip).size) : '?'} MB)`);

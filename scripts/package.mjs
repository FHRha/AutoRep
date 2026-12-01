import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'fs';
import { execSync } from 'child_process';
import { resolve } from 'path';

const root = process.cwd();
const mode = process.argv[2] || 'local'; // 'local' | 'release'

const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf-8'));
const version = pkg.version || '1.0.0';

const distDir = resolve(root, 'dist');
const artifactsDir = resolve(root, 'artifacts');
const unpackedDir = resolve(artifactsDir, 'unpacked');
const zipPath = resolve(artifactsDir, `autorep-v${version}.zip`);

console.log(`[AutoRep] Running typecheck and Vite build (${mode})...`);
execSync('npm run build', { stdio: 'inherit', cwd: root });

mkdirSync(artifactsDir, { recursive: true });

if (existsSync(unpackedDir)) {
  rmSync(unpackedDir, { recursive: true, force: true });
}
cpSync(distDir, unpackedDir, { recursive: true });
console.log(`[AutoRep] Unpacked extension ready: ${unpackedDir}`);

if (mode === 'release') {
  if (existsSync(zipPath)) {
    rmSync(zipPath, { force: true });
  }

  if (process.platform === 'win32') {
    execSync(
      `powershell -NoProfile -Command "Compress-Archive -Path '${unpackedDir}\\*' -DestinationPath '${zipPath}' -Force"`,
      { stdio: 'inherit' },
    );
  } else {
    execSync(`cd "${unpackedDir}" && zip -r "${zipPath}" .`, { stdio: 'inherit' });
  }

  // Also keep a stable latest-release zip name if needed
  const latestZip = resolve(artifactsDir, 'autorep-latest.zip');
  copyFileSync(zipPath, latestZip);
  console.log(`[AutoRep] Release archive ready: ${zipPath}`);
}

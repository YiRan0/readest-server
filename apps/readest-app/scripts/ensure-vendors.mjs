import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const requiredFiles = [
  'public/vendor/pdfjs/pdf.min.mjs',
  'public/vendor/pdfjs/pdf.worker.min.mjs',
  'public/vendor/simplecc/simplecc_wasm.js',
];

const missingFiles = requiredFiles.filter((file) => !existsSync(path.resolve(process.cwd(), file)));

if (missingFiles.length === 0) {
  console.log('[ensure-vendors] All vendor assets are ready.');
  process.exit(0);
}

console.log('[ensure-vendors] Missing vendor assets detected:');
missingFiles.forEach((file) => console.log(`- ${file}`));
console.log('[ensure-vendors] Running `pnpm setup-vendors`...');

const result = spawnSync('pnpm', ['setup-vendors'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log('[ensure-vendors] Vendor assets are prepared.');

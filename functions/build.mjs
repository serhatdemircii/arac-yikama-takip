import { build } from 'esbuild';
await build({
  entryPoints: ['src/index.ts'], outfile: 'lib/index.js', bundle: true, platform: 'node',
  target: 'node20', format: 'cjs', external: ['firebase-admin', 'firebase-functions', '@google-cloud/vision'],
});
// e2e testi için firebase-functions'a bağlı olmayan çekirdek
await build({
  entryPoints: ['src/endOfDay.ts'], outfile: 'lib/testable.js', bundle: true, platform: 'node',
  target: 'node20', format: 'esm', external: ['firebase-admin', 'firebase-functions'],
});
// GitHub iş akışının çalıştırdığı gün sonu betiği (node functions/lib/gun-sonu.mjs)
await build({
  entryPoints: ['src/gunSonuCli.ts'], outfile: 'lib/gun-sonu.mjs', bundle: true, platform: 'node',
  target: 'node20', format: 'esm', external: ['firebase-admin'],
});

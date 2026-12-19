import { build } from 'esbuild';
await build({
  entryPoints: ['src/index.ts'], outfile: 'lib/index.js', bundle: true, platform: 'node',
  target: 'node20', format: 'cjs', external: ['firebase-admin', 'firebase-functions'],
});

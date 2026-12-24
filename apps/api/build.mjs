import { cp, rm } from 'node:fs/promises';
import { build } from 'esbuild';

await rm('dist', { recursive: true, force: true });

await build({
  entryPoints: ['src/server.ts'],
  outfile: 'dist/server.js',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  // npm packages are loaded from node_modules. Our own shared package is TypeScript, so it is
  // compiled into the bundle.
  packages: 'external',
  alias: { '@krikbuzz/shared': '../../packages/shared/src/index.ts' },
});

await cp('src/db/migrations', 'dist/migrations', { recursive: true });
console.log('Built dist/server.js');

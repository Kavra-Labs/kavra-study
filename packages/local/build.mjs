// Puts our own core code inside the published file, so the package installs on any computer.
// Third-party libraries stay ordinary dependencies.
import { build } from 'esbuild';
import { chmod, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { version, dependencies } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));

await rm(new URL('./dist', import.meta.url), { recursive: true, force: true });
await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: Object.keys(dependencies).flatMap((d) => [d, `${d}/*`]),
  define: { __VERSION__: JSON.stringify(version) },
});
await chmod(new URL('./dist/index.js', import.meta.url), 0o755);

// Builds kavra-study.mcpb, the one-file extension a student double-clicks to add Kavra Study to Claude Desktop.
// Claude Desktop brings its own Node, so the student installs nothing else.
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build');
const stage = join(out, 'extension');
const pkg = JSON.parse(await readFile(join(root, 'packages/local/package.json'), 'utf8'));
const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });

await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await cp(join(root, 'packages/local/dist/index.js'), join(stage, 'dist/index.js'));
await cp(join(root, 'LICENSE'), join(stage, 'LICENSE'));
await writeFile(
  join(stage, 'package.json'),
  JSON.stringify({ name: pkg.name, version: pkg.version, type: 'module', license: pkg.license, dependencies: pkg.dependencies }, null, 2),
);
await writeFile(
  join(stage, 'manifest.json'),
  JSON.stringify(
    {
      manifest_version: '0.3',
      name: 'kavra-study',
      display_name: 'Kavra Study',
      version: pkg.version,
      description: 'A study memory for university students. It knows your course, asks you questions, and remembers what you missed.',
      author: { name: 'Kavra Labs', url: 'https://kavralabs.app' },
      homepage: 'https://kavralabs.app',
      repository: { type: 'git', url: 'https://github.com/Kavra-Labs/kavra-study' },
      license: pkg.license,
      server: {
        type: 'node',
        entry_point: 'dist/index.js',
        mcp_config: { command: 'node', args: ['${__dirname}/dist/index.js'] },
      },
      tools: ['setup_course', 'start_session', 'next_step', 'get_progress', 'set_profile'].map((name) => ({ name })),
      compatibility: { runtimes: { node: '>=20.0.0' } },
    },
    null,
    2,
  ),
);
// The libraries go into the extension as ordinary folders, with their licences.
run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund', '--no-package-lock'], stage);
const cli = join(root, 'node_modules/@anthropic-ai/mcpb/dist/cli/cli.js');
execFileSync(process.execPath, [cli, 'validate', join(stage, 'manifest.json')], { stdio: 'inherit' });
execFileSync(process.execPath, [cli, 'pack', stage, join(out, 'kavra-study.mcpb')], { stdio: 'inherit' });

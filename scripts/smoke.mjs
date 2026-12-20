// Installs the package the way a stranger would (from the packed file, outside this repo),
// starts it like an AI app does and runs the first steps. Also starts the built extension if there is one.
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const temp = await mkdtemp(join(tmpdir(), 'kavra-smoke-'));
const npm = (args, cwd) => execFileSync('npm', args, { cwd, stdio: 'pipe', shell: process.platform === 'win32' });

async function talk(entry, data) {
  const client = new Client({ name: 'smoke', version: '0' });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [entry], env: { ...process.env, KAVRA_STUDY_DIR: data } }),
  );
  const tools = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(tools, ['get_progress', 'next_step', 'set_profile', 'setup_course', 'start_session']);
  const call = async (name, args) => {
    const r = await client.callTool({ name, arguments: args });
    assert.ok(!r.isError, `${name}: ${r.content[0]?.text}`);
    return r.structuredContent;
  };
  await call('setup_course', {
    course: { name: 'Smoke test', sources: [{ id: 'src_notes', kind: 'notes', title: 'Notes' }], weeks: [{ number: 1, topics: [{ name: 'One topic' }] }] },
  });
  const step = await call('start_session', { mode: 'study' });
  assert.ok(step.session_id, 'no session started');
  await client.close();
  assert.ok((await readdir(data)).includes('map.json'), 'nothing was saved');
}

try {
  npm(['pack', '--workspace', 'kavra-study', '--pack-destination', temp], root);
  const [tarball] = (await readdir(temp)).filter((f) => f.endsWith('.tgz'));
  npm(['install', '--no-audit', '--no-fund', join(temp, tarball)], temp);
  await talk(join(temp, 'node_modules/kavra-study/dist/index.js'), join(temp, 'data'));
  console.log('Package: installs and runs.');

  const extension = join(root, 'build/extension/dist/index.js');
  if (existsSync(extension)) {
    await talk(extension, join(temp, 'data-extension'));
    console.log('Extension: runs.');
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}

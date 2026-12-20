#!/usr/bin/env node
// Local shell: runs the Kavra Study MCP server over stdio and keeps data in a folder on this computer.
// Folder: $KAVRA_STUDY_DIR, or ~/.kavra-study if not set.
//
//   kavra-study                 run the server (this is what Claude Desktop starts)
//   kavra-study export [file]   write everything to one file (default: kavra-study-export.json)
//   kavra-study import <file>   load an export into an empty data folder
//   kavra-study delete --yes    delete all data in the data folder

import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer, DEFAULT_PROFILE, exportData, importData } from '@kavra-study/core';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { FileStore } from './file-store.js';

declare const __VERSION__: string;

const dir = process.env.KAVRA_STUDY_DIR || join(homedir(), '.kavra-study');
const store = new FileStore(dir);
const [command, arg] = process.argv.slice(2);

async function main(): Promise<number> {
  switch (command) {
    case undefined: {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const server = createServer({ store, name: 'kavra-study-local', version: __VERSION__, timezone });
      await server.connect(new StdioServerTransport());
      // stdout belongs to the protocol; anything for humans goes to stderr.
      console.error(`Kavra Study is running. Data folder: ${dir}`);
      return -1;
    }
    case 'export': {
      const file = resolve(arg ?? 'kavra-study-export.json');
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const data = await exportData(store, new Date(), { ...DEFAULT_PROFILE, timezone });
      await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
      console.log(`Exported ${data.map.courses.length} course(s) and ${data.log.length} log lines to ${file}`);
      return 0;
    }
    case 'import': {
      if (!arg) {
        console.error('Usage: kavra-study import <file>');
        return 1;
      }
      const done = await importData(store, JSON.parse(await readFile(resolve(arg), 'utf8')));
      console.log(`Imported ${done.courses} course(s) and ${done.log} log lines into ${dir}`);
      return 0;
    }
    case 'delete': {
      if (arg !== '--yes') {
        console.error(`This deletes all your Kavra Study data in ${dir} and cannot be undone.`);
        console.error('Export first if you want a copy. To go on, run the same command again with --yes at the end.');
        return 1;
      }
      await store.deleteAll();
      console.log(`Deleted all data in ${dir}`);
      return 0;
    }
    default:
      console.error('Commands: kavra-study | export [file] | import <file> | delete --yes');
      return 1;
  }
}

try {
  const code = await main();
  if (code >= 0) process.exit(code);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

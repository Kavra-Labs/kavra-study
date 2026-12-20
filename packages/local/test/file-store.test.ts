import { appendFile, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Course, LogEntry } from '@kavra-study/core';
import { FileStore } from '../src/file-store.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'kavra-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const course = (n: number) => ({ id: `cr_${n}00`, name: `Course ${n}`, sources: [], weeks: [] }) as unknown as Course;
const line = (n: number) => ({ schema_version: 1, n }) as unknown as LogEntry;

describe('file store', () => {
  it('keeps every course when writes overlap, also from two processes', async () => {
    const a = new FileStore(dir);
    const b = new FileStore(dir);
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).saveCourse(course(i))));
    expect((await a.getMap()).courses).toHaveLength(20);
    expect((await readdir(dir)).filter((f) => f.endsWith('.tmp') || f === '.lock')).toEqual([]);
  });

  it('does not lose the next log line after a half-written one', async () => {
    const store = new FileStore(dir);
    await store.appendLog(line(1));
    await appendFile(join(dir, 'log.jsonl'), '{"schema_version":1,"n":');
    await store.appendLog(line(2));
    expect(await store.getLog()).toEqual([line(1), line(2)]);
  });

  it('names a damaged file and keeps the version before the last change', async () => {
    const store = new FileStore(dir);
    await store.saveCourse(course(1));
    await store.saveCourse(course(2));
    expect(JSON.parse(await readFile(join(dir, 'map.json.bak'), 'utf8')).courses).toHaveLength(1);
    await writeFile(join(dir, 'map.json'), '{oops');
    await expect(store.getMap()).rejects.toThrow(/map\.json is damaged.*map\.json\.bak/);
  });

  it.skipIf(process.platform === 'win32')('lets only the owner read the files', async () => {
    await new FileStore(dir).saveCourse(course(1));
    expect((await stat(join(dir, 'map.json'))).mode & 0o777).toBe(0o600);
  });

  it('deletes the backups too', async () => {
    const store = new FileStore(dir);
    await store.saveCourse(course(1));
    await store.saveCourse(course(2));
    await store.deleteAll();
    expect(await readdir(dir)).toEqual([]);
  });
});

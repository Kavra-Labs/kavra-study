// Keeps the student's data in plain files in one folder (docs/data-schema.md, "Yerel paket"):
//   map.json       Map
//   profile.json   Profile
//   log.jsonl      Log, one JSON object per line, append-only
//   sessions.json  Open and recent sessions (server-internal)

import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { migrate, SCHEMA_VERSION, type Course, type CourseMap, type LogEntry, type Profile, type Session, type Store } from '@kavra-study/core';

const SESSION_KEEP_HOURS = 24;

export class FileStore implements Store {
  constructor(private readonly dir: string) {}

  private path(name: string) {
    return join(this.dir, name);
  }

  private async readJson<T>(name: string, fallback: T): Promise<T> {
    try {
      return JSON.parse(await readFile(this.path(name), 'utf8')) as T;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
      throw e;
    }
  }

  /** Write to a temp file, then rename, so a crash never leaves half a file. */
  private async writeJson(name: string, data: unknown) {
    await mkdir(this.dir, { recursive: true });
    const tmp = this.path(`${name}.tmp`);
    await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`);
    await rename(tmp, this.path(name));
  }

  /** Deletes every file this store wrote. The folder itself stays. */
  async deleteAll() {
    for (const name of ['map.json', 'profile.json', 'log.jsonl', 'sessions.json']) {
      await rm(this.path(name), { force: true });
    }
  }

  async getMap(): Promise<CourseMap> {
    return migrate(await this.readJson<CourseMap>('map.json', { schema_version: SCHEMA_VERSION, courses: [] }), 'map.json');
  }

  async saveCourse(course: Course) {
    const map = await this.getMap();
    const i = map.courses.findIndex((c) => c.id === course.id);
    if (i >= 0) map.courses[i] = course;
    else map.courses.push(course);
    await this.writeJson('map.json', map);
  }

  async getProfile(): Promise<Profile | null> {
    const p = await this.readJson<Profile | null>('profile.json', null);
    return p && migrate(p, 'profile.json');
  }

  async saveProfile(profile: Profile) {
    await this.writeJson('profile.json', profile);
  }

  async appendLog(entry: LogEntry) {
    await mkdir(this.dir, { recursive: true });
    await appendFile(this.path('log.jsonl'), `${JSON.stringify(entry)}\n`);
  }

  async getLog(): Promise<LogEntry[]> {
    let text = '';
    try {
      text = await readFile(this.path('log.jsonl'), 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
    const lines: LogEntry[] = [];
    for (const raw of text.split('\n')) {
      if (!raw.trim()) continue;
      try {
        lines.push(migrate(JSON.parse(raw) as LogEntry, 'A log line'));
      } catch (e) {
        // A half-written last line after a crash is skipped; the lines before it stay readable.
        if (e instanceof SyntaxError) continue;
        throw e;
      }
    }
    return lines;
  }

  private async sessions(): Promise<Session[]> {
    return this.readJson<Session[]>('sessions.json', []);
  }

  async getSession(id: string) {
    return (await this.sessions()).find((s) => s.id === id) ?? null;
  }

  async getOpenSession() {
    return (await this.sessions()).find((s) => s.status === 'open') ?? null;
  }

  async saveSession(session: Session) {
    const cutoff = Date.now() - SESSION_KEEP_HOURS * 3_600_000;
    const kept = (await this.sessions()).filter((s) => s.id !== session.id && (s.status === 'open' || Date.parse(s.created_at) > cutoff));
    await this.writeJson('sessions.json', [...kept, session]);
  }
}

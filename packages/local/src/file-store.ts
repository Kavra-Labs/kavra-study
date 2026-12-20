// Keeps the student's data in plain files in one folder (docs/data-schema.md, "Yerel paket"):
//   map.json       Map
//   profile.json   Profile
//   log.jsonl      Log, one JSON object per line, append-only
//   sessions.json  Open and recent sessions (server-internal)

import { randomBytes } from 'node:crypto';
import { appendFile, copyFile, mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { migrate, SCHEMA_VERSION, type Course, type CourseMap, type LogEntry, type Profile, type Session, type Store } from '@kavra-study/core';

const SESSION_KEEP_HOURS = 24;
/** A lock older than this was left behind by a process that died. */
const LOCK_STALE_MS = 10_000;
const LOCK_WAIT_MS = 15_000;
// The data is the student's own: only their account may read it.
const DIR_MODE = 0o700;
const FILE_MODE = 0o600;

export class FileStore implements Store {
  constructor(private readonly dir: string) {}

  private path(name: string) {
    return join(this.dir, name);
  }

  private queue: Promise<unknown> = Promise.resolve();

  /**
   * One write at a time: a queue inside this process, and a lock file against a second process
   * (Claude Desktop and Claude Code can both be open on the same folder).
   */
  private locked<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      await mkdir(this.dir, { recursive: true, mode: DIR_MODE });
      const lock = this.path('.lock');
      const until = Date.now() + LOCK_WAIT_MS;
      for (;;) {
        try {
          await (await open(lock, 'wx', FILE_MODE)).close();
          break;
        } catch (e) {
          // Windows reports EPERM while another process is removing the file.
          const code = (e as NodeJS.ErrnoException).code;
          if (code !== 'EEXIST' && code !== 'EPERM') throw e;
          const age = await stat(lock).then((s) => Date.now() - s.mtimeMs, () => 0);
          if (age > LOCK_STALE_MS) await rm(lock, { force: true });
          else if (Date.now() > until) throw new Error(`Another Kavra Study is writing to ${this.dir}. Try again.`);
          else await new Promise((done) => setTimeout(done, 10 + Math.random() * 20));
        }
      }
      try {
        return await work();
      } finally {
        await rm(lock, { force: true });
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }

  private async readJson<T>(name: string, fallback: T): Promise<T> {
    try {
      return JSON.parse(await readFile(this.path(name), 'utf8')) as T;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
      if (e instanceof SyntaxError) {
        throw new Error(`${this.path(name)} is damaged and cannot be read. The version before the last change is in ${this.path(name)}.bak.`);
      }
      throw e;
    }
  }

  /** Write to a temp file, then rename, so a crash never leaves half a file. */
  private async writeJson(name: string, data: unknown) {
    const tmp = this.path(`${name}.${process.pid}-${randomBytes(4).toString('hex')}.tmp`);
    await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode: FILE_MODE });
    await copyFile(this.path(name), this.path(`${name}.bak`)).catch(() => {});
    // On Windows a rename fails for a moment while another process is reading the file.
    for (let attempt = 1; ; attempt++) {
      try {
        return await rename(tmp, this.path(name));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EPERM' || attempt === 20) throw e;
        await new Promise((done) => setTimeout(done, 25));
      }
    }
  }

  /** Deletes every file this store wrote. The folder itself stays. */
  async deleteAll() {
    await this.locked(async () => {
      for (const name of await readdir(this.dir)) {
        if (/^(map\.json|profile\.json|log\.jsonl|sessions\.json)(\..*)?$/.test(name)) await rm(this.path(name), { force: true });
      }
    });
  }

  async getMap(): Promise<CourseMap> {
    return migrate(await this.readJson<CourseMap>('map.json', { schema_version: SCHEMA_VERSION, courses: [] }), 'map.json');
  }

  async saveCourse(course: Course) {
    await this.locked(async () => {
      const map = await this.getMap();
      const i = map.courses.findIndex((c) => c.id === course.id);
      if (i >= 0) map.courses[i] = course;
      else map.courses.push(course);
      await this.writeJson('map.json', map);
    });
  }

  async getProfile(): Promise<Profile | null> {
    const p = await this.readJson<Profile | null>('profile.json', null);
    return p && migrate(p, 'profile.json');
  }

  async saveProfile(profile: Profile) {
    await this.locked(() => this.writeJson('profile.json', profile));
  }

  async appendLog(entry: LogEntry) {
    await this.locked(async () => {
      const file = this.path('log.jsonl');
      // A crash can leave a half-written last line. Start on a new one so this entry is not lost with it.
      const text = await readFile(file, 'utf8').catch(() => '');
      const gap = text && !text.endsWith('\n') ? '\n' : '';
      await appendFile(file, `${gap}${JSON.stringify(entry)}\n`, { mode: FILE_MODE });
    });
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
    await this.locked(async () => {
      const cutoff = Date.now() - SESSION_KEEP_HOURS * 3_600_000;
      const kept = (await this.sessions()).filter((s) => s.id !== session.id && (s.status === 'open' || Date.parse(s.created_at) > cutoff));
      await this.writeJson('sessions.json', [...kept, session]);
    });
  }
}

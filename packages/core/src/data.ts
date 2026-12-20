// Schema versions, export and import. Rules: docs/data-schema.md ("Şema sürümleri") and schemas/export.schema.json.

import { cleanText } from './clean.js';
import type { Store } from './store.js';
import { SCHEMA_VERSION, type CourseMap, type LogEntry, type Profile } from './types.js';

type Versioned = { schema_version: number };

/**
 * Forward migrations: MIGRATIONS[n] turns a version n record into version n + 1.
 * Every schema change adds one step here, together with schemas/, examples/ and docs/data-schema.md.
 * Version 1 is the first version, so there are no steps yet.
 */
const MIGRATIONS: Record<number, (record: Versioned & Record<string, unknown>) => Versioned & Record<string, unknown>> = {};

/** Brings a stored record up to the current version. Refuses records written by a newer version. */
export function migrate<T extends Versioned>(record: T, what: string): T {
  let r = record as Versioned & Record<string, unknown>;
  if (typeof r.schema_version !== 'number' || r.schema_version < 1) {
    throw new Error(`${what} has no valid schema_version.`);
  }
  if (r.schema_version > SCHEMA_VERSION) {
    throw new Error(`${what} was written by a newer version (schema ${r.schema_version}). Update Kavra Study to read it.`);
  }
  while (r.schema_version < SCHEMA_VERSION) {
    const step = MIGRATIONS[r.schema_version];
    if (!step) throw new Error(`No migration from schema ${r.schema_version} for ${what}.`);
    r = step(r);
  }
  return r as unknown as T;
}

export interface ExportFile {
  schema_version: number;
  exported_at: string;
  map: CourseMap;
  profile: Profile;
  log: LogEntry[];
}

/** Everything held about the student, in one file (export.schema.json). */
export async function exportData(store: Store, now: Date, fallbackProfile: Profile): Promise<ExportFile> {
  return {
    schema_version: SCHEMA_VERSION,
    exported_at: now.toISOString(),
    map: await store.getMap(),
    profile: (await store.getProfile()) ?? fallbackProfile,
    log: await store.getLog(),
  };
}

/** Loads an export into an empty store. Refuses to mix with data that is already there. */
export async function importData(store: Store, file: unknown): Promise<{ courses: number; log: number }> {
  const f = file as Partial<ExportFile> | null;
  if (!f || typeof f !== 'object' || !f.map || !f.profile || !Array.isArray(f.log)) {
    throw new Error('This is not a Kavra Study export file.');
  }
  migrate(f as Versioned, 'The export file');
  const map = migrate(f.map, 'The course map');
  const profile = migrate(f.profile, 'The profile');
  const log = f.log.map((l, i) => migrate(l, `Log line ${i + 1}`));

  const list = Array.isArray;
  const whole =
    list(map.courses) &&
    map.courses.every(
      (c) =>
        typeof c?.id === 'string' && typeof c.name === 'string' && list(c.sources) && list(c.weeks) && c.weeks.every((w) => list(w?.topics)),
    );
  if (!whole) throw new Error('The course map in this file is incomplete, so nothing was imported.');

  const existing = await store.getMap();
  if (existing.courses.length > 0 || (await store.getLog()).length > 0) {
    throw new Error('There is already data here. Export it and delete it first, then import.');
  }
  for (const course of map.courses) await store.saveCourse(cleanText(course));
  await store.saveProfile(cleanText(profile));
  for (const line of log) await store.appendLog(cleanText(line));
  return { courses: map.courses.length, log: log.length };
}

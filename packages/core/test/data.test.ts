import { describe, expect, it } from 'vitest';
import { exportData, importData, migrate, MemoryStore, SCHEMA_VERSION } from '../src/index.js';
import { connect, MICRO_COURSE, schemaErrors } from './helpers.js';

describe('schema versions', () => {
  it('reads the current version and refuses a newer one', () => {
    expect(migrate({ schema_version: SCHEMA_VERSION, x: 1 }, 'x')).toEqual({ schema_version: SCHEMA_VERSION, x: 1 });
    expect(() => migrate({ schema_version: SCHEMA_VERSION + 1 }, 'map.json')).toThrow(/newer version/);
    expect(() => migrate({} as never, 'map.json')).toThrow(/no valid schema_version/);
  });
});

describe('export and import', () => {
  it('exports in the schema format and imports into an empty store only', async () => {
    const { call, store } = await connect();
    await call('setup_course', { course: MICRO_COURSE });
    const a = await call('start_session', { mode: 'study', length: 1 });
    await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' });

    const file = await exportData(store, new Date('2027-02-01T10:00:00Z'), { schema_version: 1, style: 'examples', length: 'normal', push: 'normal', language: 'en', timezone: 'UTC' });
    expect(schemaErrors('export', file)).toBeNull();
    expect(file.log).toHaveLength(1);

    const fresh = new MemoryStore();
    expect(await importData(fresh, JSON.parse(JSON.stringify(file)))).toEqual({ courses: 1, log: 1 });
    expect((await fresh.getMap()).courses[0]!.name).toBe(MICRO_COURSE.name);
    await expect(importData(fresh, file)).rejects.toThrow(/already data here/);
    await expect(importData(new MemoryStore(), { hello: 1 })).rejects.toThrow(/not a Kavra Study export/);
  });
});

describe('tool output schemas', () => {
  it('every tool declares one', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    for (const t of tools) expect(t.outputSchema, t.name).toBeDefined();
  });
});

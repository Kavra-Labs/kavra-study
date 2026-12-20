import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it } from 'vitest';
import { createServer, MemoryStore } from '../src/index.js';
import { MICRO_COURSE } from './helpers.js';

describe('default time zone', () => {
  it('uses the time zone the shell passes until the student sets one', async () => {
    const store = new MemoryStore();
    // 22:30 UTC on 1 Feb is already 2 Feb in Istanbul.
    const server = createServer({ store, now: () => new Date('2027-02-01T22:30:00Z'), timezone: 'Europe/Istanbul' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(b);
    const client = new Client({ name: 't', version: '0' });
    await client.connect(a);
    const call = async (name: string, args: Record<string, unknown>) =>
      (await client.callTool({ name, arguments: args })).structuredContent as Record<string, any>;
    await call('setup_course', { course: MICRO_COURSE });
    const s = await call('start_session', { mode: 'study', length: 1 });
    const q = await call('next_step', { session_id: s.session_id, step_id: s.step.step_id, ready: true, skip_page: true });
    await call('next_step', { session_id: s.session_id, step_id: q.step.step_id, result: 'correct' });
    expect((await store.getLog())[0]!.local_day).toBe('2027-02-02');
  });
});

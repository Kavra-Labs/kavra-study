import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { createServer, MemoryStore } from '../src/index.js';

/** A small economics course, in the shape the model would send to setup_course. */
export const MICRO_COURSE = {
  name: 'Principles of Microeconomics',
  code: 'ECON 101',
  sources: [
    { id: 'src_syllabus', kind: 'syllabus', title: 'ECON 101 Syllabus' },
    { id: 'src_book', kind: 'textbook', title: 'Principles of Microeconomics', has_answer_key: true },
  ],
  weeks: [
    {
      number: 1,
      title: 'Supply and demand',
      topics: [
        {
          name: 'Demand curve',
          locations: [{ source_id: 'src_book', ref: 'Chapter 3.1', page_from: 60, page_to: 66 }],
          exercises: [
            { source_id: 'src_book', ref: 'Chapter 3, Exercise 1', page: 80, answer_ref: 'Answer key, page 400', difficulty: 1 },
            { source_id: 'src_book', ref: 'Chapter 3, Exercise 4', page: 81, answer_ref: 'Answer key, page 400', difficulty: 2 },
          ],
        },
        { name: 'Market equilibrium', locations: [{ source_id: 'src_book', ref: 'Chapter 3.2', page_from: 67, page_to: 72 }] },
      ],
    },
    {
      number: 2,
      title: 'Elasticity',
      topics: [
        {
          name: 'Price elasticity of demand',
          emphasis: { level: 'stressed' },
          locations: [{ source_id: 'src_book', ref: 'Chapter 5.1', page_from: 112, page_to: 118 }],
        },
        { name: 'Income elasticity', locations: [{ source_id: 'src_book', ref: 'Chapter 5.3' }] },
      ],
    },
  ],
};

const topic = (name: string, level?: 'stressed') => ({
  name,
  locations: [{ source_id: 'src_notes', ref: `Section on ${name}` }],
  ...(level && { emphasis: { level } }),
});

/** Nine topics over two weeks, like a chapter that a quiz covers as a whole. The clock starts on 2027-02-01. */
export const CHAPTER_COURSE = {
  name: 'Game Theory',
  sources: [{ id: 'src_notes', kind: 'notes', title: 'Chapter 4 notes' }],
  weeks: [
    { number: 1, title: 'Basics', starts_on: '2027-01-04', topics: [topic('Dominance')] },
    { number: 6, title: 'Extensive form I', starts_on: '2027-01-18', topics: ['Strategies', 'Subgames', 'Backward induction'].map((n) => topic(n)) },
    {
      number: 7,
      title: 'Extensive form II',
      starts_on: '2027-01-25',
      topics: ['Entry', 'Coordination', 'Bluffing', 'Stackelberg', 'Bargaining', 'Centipede'].map((n) => topic(n, 'stressed')),
    },
  ],
};

export class Clock {
  constructor(public t = new Date('2027-02-01T09:00:00Z')) {}
  now = () => new Date(this.t);
  addHours(h: number) {
    this.t = new Date(this.t.getTime() + h * 3_600_000);
  }
  addDays(d: number) {
    this.addHours(d * 24);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Data = any;

export async function connect(opts: { pages?: boolean } = {}) {
  const store = new MemoryStore();
  const clock = new Clock();
  const server = createServer({ store, now: clock.now });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client(
    { name: 'test', version: '0' },
    opts.pages
      ? { capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } } as never }
      : undefined,
  );
  await client.connect(clientSide);

  async function raw(name: string, args: Record<string, unknown>) {
    return client.callTool({ name, arguments: args });
  }
  /** Calls a tool exactly as given. */
  async function callExact(name: string, args: Record<string, unknown> = {}): Promise<Data> {
    const res = await raw(name, args);
    if (res.isError) throw new Error(`${name} failed: ${JSON.stringify(res.content)}`);
    return res.structuredContent;
  }
  /** Like callExact, but says yes to the plan and skips the summary page, so start_session returns the first question. */
  async function call(name: string, args: Record<string, unknown> = {}): Promise<Data> {
    const r = await callExact(name, args);
    if (name === 'start_session' && r.step?.kind === 'confirm_plan') {
      const next = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true, skip_page: true });
      return { ...next, plan: r.plan };
    }
    return r;
  }
  return { client, store, clock, call, callExact, raw };
}

/** Validates a record against one of the repo's JSON Schemas. */
const schemaDir = fileURLToPath(new URL('../../../schemas/', import.meta.url));
const ajv = new Ajv2020({ strict: true, strictRequired: false });
addFormats.default(ajv);
for (const f of ['common', 'map', 'profile', 'log-entry', 'export']) {
  ajv.addSchema(JSON.parse(readFileSync(`${schemaDir}${f}.schema.json`, 'utf8')));
}
export function schemaErrors(schema: 'map' | 'profile' | 'log-entry' | 'export', data: unknown): string | null {
  const validate = ajv.getSchema(`https://kavra.study/schemas/${schema}.schema.json`)!;
  return validate(data) ? null : ajv.errorsText(validate.errors);
}

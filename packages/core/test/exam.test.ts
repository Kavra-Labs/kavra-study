import { describe, expect, it } from 'vitest';
import { CHAPTER_COURSE, connect, schemaErrors, type Data } from './helpers.js';

const QUIZ = { name: 'Quiz 2', date: '2027-02-02', weeks: [6, 7] };

async function beforeQuiz(assessments: unknown[] = [QUIZ]) {
  const t = await connect();
  await t.call('setup_course', { course: { ...CHAPTER_COURSE, assessments } });
  return t;
}
type T = Awaited<ReturnType<typeof connect>>;

/** Runs the session to the end and returns every step as "kind" or "hint label: topic". */
async function run(t: T, r: Data, answer: (step: Data) => string) {
  const seen: Data[] = [];
  while (r.step.kind !== 'session_summary') {
    seen.push(r);
    const base = { session_id: r.session_id, step_id: r.step.step_id };
    r = await t.callExact('next_step', r.step.kind === 'write_page' ? { ...base, done: true } : { ...base, result: answer(r.step) });
  }
  return { seen, summary: r };
}
const phase = (s: Data) => (s.step.kind === 'write_page' ? 'page' : s.step.progress_hint.split(',')[0]);

describe('study page in parts', () => {
  it('teaches three topics, asks about them, then goes on with the next three on the same page', async () => {
    const t = await connect();
    await t.call('setup_course', { course: CHAPTER_COURSE });
    const r = await t.callExact('start_session', { mode: 'study', scope: { weeks: [6, 7] } });
    expect(r.plan).toContain('You go in 3 parts');
    const first = await t.callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    const { seen } = await run(t, first, () => 'correct');
    const pages = seen.filter((s) => s.step.kind === 'write_page').map((s) => s.next.instruction as string);
    expect(seen.map((s) => (s.step.kind === 'write_page' ? 'P' : 'q')).join('')).toBe('PqqqPqqqPqqqq');
    expect(pages[0]).toContain('Make a study page');
    expect(pages[0]).toContain('"The logic"');
    expect(pages[0]).toContain('"Backward induction"');
    expect(pages[0]).not.toContain('"Entry"');
    expect(pages[0]).not.toContain('Which method for which question');
    expect(pages[1]).toContain('Add the next part');
    expect(pages[2]).toContain('Which method for which question');
    for (const p of pages) expect(p).toContain('Your turn');
    const log = await t.store.getLog();
    expect(log.filter((l) => l.kind === 'page')).toHaveLength(9);
    for (const line of log) expect(schemaErrors('log-entry', line)).toBeNull();
  });
});

describe('exam in the next few days', () => {
  it('"study" checks every topic, repairs only the weak ones, then gives a mock quiz', async () => {
    const t = await beforeQuiz();
    const r = await t.callExact('start_session', { mode: 'study' });
    expect(r.plan).toContain('Quiz 2 is tomorrow. It is about Weeks 6, 7: 9 topics.');
    expect(r.step.report_with.fields).toContain('skip_check');
    const first = await t.callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    const weak = ['Subgames', 'Bluffing'];
    const { seen, summary } = await run(t, first, (s) => (s.progress_hint.startsWith('Quick') && weak.includes(s.topic.name) ? 'wrong' : 'correct'));
    expect(seen.map(phase)).toEqual([...Array(9).fill('Quick check'), 'page', 'Weak topics', 'Weak topics', ...Array(4).fill('Mock quiz')]);
    expect(seen.filter((s) => phase(s) === 'Weak topics').map((s) => s.step.topic.name)).toEqual(weak);
    expect(seen.filter((s) => phase(s) === 'Mock quiz').map((s) => s.step.topic.name).slice(-2)).toEqual(weak);
    expect(seen[0]!.step.rules.hints_allowed).toBe(0);
    const mock = seen.at(-1)!.next.instruction as string;
    expect(mock).toContain('Do not say or hint which topic');
    expect(mock).toContain('After you grade, show this line');
    expect(mock).toContain('Never ask the student for an old exam');
    expect(summary.next.instruction).toContain('challenge weeks 6, 7');
    for (const line of await t.store.getLog()) expect(schemaErrors('log-entry', line)).toBeNull();
  });

  it('a student who has not studied yet starts with the study page, not with guessing', async () => {
    const t = await beforeQuiz();
    const r = await t.callExact('start_session', { mode: 'study', scope: { weeks: [6, 7] } });
    const first = await t.callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true, skip_check: true });
    expect(first.step.kind).toBe('write_page');
    expect(first.next.instruction).toContain('"Strategies"');
    const { seen, summary } = await run(t, first, () => 'correct');
    expect(seen.map(phase).filter((p) => p === 'page')).toHaveLength(3);
    const practised = seen.filter((s) => phase(s) === 'Weak topics').map((s) => s.step.topic.name);
    expect(new Set(practised).size).toBe(9);
    // The mock quiz reaches the end of the chapter, not only its first four topics.
    const mock = seen.filter((s) => phase(s) === 'Mock quiz').map((s) => s.step.topic.name);
    expect(new Set(mock).size).toBe(4);
    expect(mock.at(-1)).toBe(practised.at(-1));
    expect(summary.next.instruction).not.toContain('Not solid yet');
  });

  it('goes on where the student stopped, without checking the same topics again', async () => {
    const t = await beforeQuiz();
    let r = await t.callExact('start_session', { mode: 'study' });
    r = await t.callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    r = await t.callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, result: 'wrong' });
    r = await t.callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, end_session: true });
    expect(r.step.kind).toBe('session_summary');
    const again = await t.callExact('start_session', { mode: 'study' });
    expect(again.plan).toContain('8 short questions');
  });

  it('only the mock quiz is left when everything was right', async () => {
    const t = await beforeQuiz();
    const r = await t.callExact('start_session', { mode: 'study' });
    const first = await t.callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    const { seen } = await run(t, first, () => 'correct');
    expect(seen.map(phase)).toEqual([...Array(9).fill('Quick check'), ...Array(4).fill('Mock quiz')]);
    const again = await t.callExact('start_session', { mode: 'study' });
    expect(again.plan).toContain('Today only a short mock quiz');
    expect(again.step.kind).toBe('confirm_plan');
    const q = await t.callExact('next_step', { session_id: again.session_id, step_id: again.step.step_id, ready: true });
    expect(q.step.progress_hint).toBe('Mock quiz, question 1 of 4');
  });

  it('does not start for homework, a later exam, or other weeks', async () => {
    for (const [a, scope] of [
      [{ ...QUIZ, name: 'Homework 3' }, undefined],
      [{ ...QUIZ, date: '2027-02-10' }, undefined],
      [QUIZ, { weeks: [1] }],
    ] as const) {
      const t = await beforeQuiz([a]);
      const r = await t.callExact('start_session', { mode: 'study', ...(scope && { scope }) });
      expect(r.plan).not.toContain('quick check');
    }
  });

  it('a set number of questions keeps the normal session, on what the exam covers', async () => {
    const t = await beforeQuiz();
    const r = await t.callExact('start_session', { mode: 'study', length: 4 });
    expect(r.plan).not.toContain('quick check');
    expect(r.plan).toContain('4 questions');
    expect(r.plan).toContain('Strategies');
  });
});

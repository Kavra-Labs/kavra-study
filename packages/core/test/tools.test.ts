import { describe, expect, it } from 'vitest';
import { SERVER_INSTRUCTIONS } from '../src/index.js';
import { connect, MICRO_COURSE, schemaErrors, type Data } from './helpers.js';

async function withCourse() {
  const t = await connect();
  const saved = await t.call('setup_course', { course: MICRO_COURSE });
  return { ...t, courseId: saved.course_id as string };
}

/** Answers every question of the open session with the given result, until the summary comes. */
async function finishSession(call: (n: string, a?: Record<string, unknown>) => Promise<Data>, start: Data, result = 'correct') {
  let reply = start;
  let asked = 0;
  while (reply.step.kind !== 'session_summary') {
    expect(reply.step.kind).toBe('ask_question');
    reply = await call('next_step', { session_id: reply.session_id, step_id: reply.step.step_id, result, hints_used: 0 });
    asked++;
  }
  return { summary: reply, asked };
}

describe('server', () => {
  it('tells the model the rules and lists five tools', async () => {
    const { client } = await connect();
    expect(client.getInstructions()).toBe(SERVER_INSTRUCTIONS);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['get_progress', 'next_step', 'set_profile', 'setup_course', 'start_session']);
    expect(tools.find((t) => t.name === 'get_progress')!.annotations?.readOnlyHint).toBe(true);
  });

  it('writes the instruction into the plain text too', async () => {
    const { raw } = await withCourse();
    const res = await raw('start_session', { mode: 'study' });
    const text = (res.content as { type: string; text: string }[])[0]!.text;
    expect(text.startsWith('WHAT TO DO NOW: ')).toBe(true);
    expect(text).toContain('call next_step');
  });
});

describe('setup_course', () => {
  it('saves a course and gives a short summary', async () => {
    const { call, store } = await connect();
    const r = await call('setup_course', { course: MICRO_COURSE });
    expect(r.saved).toBe(true);
    expect(r.summary).toEqual({ weeks: 2, topics: 4, topics_with_book_exercises: 1 });
    expect(r.next.instruction).toContain("type 'study'");
    expect(schemaErrors('map', await store.getMap())).toBeNull();
  });

  it('returns a correction instead of saving a broken map', async () => {
    const { call, store } = await connect();
    const broken = structuredClone(MICRO_COURSE);
    broken.weeks[1]!.topics = [];
    broken.weeks[0]!.topics[1]!.locations = [{ source_id: 'src_slides', ref: 'Slide 3' }] as never;
    const r = await call('setup_course', { course: broken });
    expect(r.saved).toBe(false);
    expect(r.problems).toHaveLength(2);
    expect(r.next.instruction).toContain('call setup_course again');
    expect((await store.getMap()).courses).toHaveLength(0);
  });

  it('keeps topic ids on update and archives a removed topic that has history', async () => {
    const { call, store, courseId } = await withCourse();
    const before = (await store.getMap()).courses[0]!;
    const [demand, equilibrium] = before.weeks[0]!.topics;

    const s = await call('start_session', { mode: 'study', length: 1 });
    expect(s.step.topic.id).toBe(demand!.id);
    await call('next_step', { session_id: s.session_id, step_id: s.step.step_id, result: 'correct' });

    // The student removes "Demand curve" and "Income elasticity". Only the first has history.
    const updated = structuredClone(MICRO_COURSE);
    updated.weeks[0]!.topics = updated.weeks[0]!.topics.filter((t) => t.name !== 'Demand curve');
    updated.weeks[1]!.topics = updated.weeks[1]!.topics.filter((t) => t.name !== 'Income elasticity');
    await call('setup_course', { course_id: courseId, course: updated });

    const after = (await store.getMap()).courses[0]!;
    expect(after.id).toBe(courseId);
    const week1 = after.weeks[0]!.topics;
    expect(week1.find((t) => t.name === 'Market equilibrium')!.id).toBe(equilibrium!.id);
    expect(week1.find((t) => t.id === demand!.id)!.archived).toBe(true);
    expect(after.weeks[1]!.topics.map((t) => t.name)).toEqual(['Price elasticity of demand']);
    expect(schemaErrors('map', await store.getMap())).toBeNull();
  });
});

describe('study session', () => {
  it('runs a full session and logs every answer in the schema format', async () => {
    const { call, store } = await withCourse();
    const start = await call('start_session', { mode: 'study' });
    // Only week 1 is open yet: two topics, each asked at most twice.
    expect(start.plan).toContain('Week 1 (Supply and demand) is new for the student (Demand curve, Market equilibrium).');
    expect(start.plan).toContain('4 questions');
    expect(start.step.progress_hint).toBe('Question 1 of 4');
    const { summary, asked } = await finishSession(call, start);
    expect(asked).toBe(4);
    expect(summary.step.summary.correct).toBe(4);
    expect(summary.step.report_with.tool).toBeNull();

    const log = await store.getLog();
    expect(log).toHaveLength(4);
    for (const line of log) expect(schemaErrors('log-entry', line)).toBeNull();
    // Never the same topic twice in a row.
    for (let i = 1; i < log.length; i++) expect(log[i]!.topic_id).not.toBe(log[i - 1]!.topic_id);
  });

  it('asks the book exercise first and new topics with the stressed one first', async () => {
    const { call } = await withCourse();
    const s = await call('start_session', { mode: 'study' });
    expect(s.step.topic.name).toBe('Demand curve');
    expect(s.step.question.origin).toBe('book');
    expect(s.step.question.source.ref).toBe('Chapter 3, Exercise 1');
    expect(s.step.instruction).toContain('word for word');
    expect(s.step.instruction).toContain('Answer key, page 400');
  });

  it('asks the model to write a question when the book has none, and remembers its summary', async () => {
    const { call, store } = await withCourse();
    let r = await call('start_session', { mode: 'study' });
    while (r.step.question?.origin !== 'generated') {
      r = await call('next_step', { session_id: r.session_id, step_id: r.step.step_id, result: 'correct' });
    }
    expect(r.step.instruction).toContain('Write one new question');
    expect(r.step.report_with.fields).toContain('question_summary');
    await call('next_step', {
      session_id: r.session_id,
      step_id: r.step.step_id,
      result: 'wrong',
      confidence: 'sure',
      why_wrong: 'Mixed up shifts of the curve and moves along it.',
      question_summary: 'Effect of a price drop on quantity demanded',
    });
    const line = (await store.getLog()).at(-1)!;
    expect(line.question?.summary).toBe('Effect of a price drop on quantity demanded');
    expect(line.why_wrong).toContain('shifts');
    expect(schemaErrors('log-entry', line)).toBeNull();
  });
});

describe('one open step', () => {
  it('does not open a second session while a step is open', async () => {
    const { call } = await withCourse();
    const a = await call('start_session', { mode: 'study' });
    const b = await call('start_session', { mode: 'study' });
    expect(b.session_id).toBe(a.session_id);
    expect(b.step.step_id).toBe(a.step.step_id);
    expect(b.next.instruction).toMatch(/^There is an unfinished step/);
  });

  it('rejects a report for a step that is not open', async () => {
    const { call, store } = await withCourse();
    const a = await call('start_session', { mode: 'study' });
    const r = await call('next_step', { session_id: a.session_id, step_id: 'st_madeup', result: 'correct' });
    expect(r.step.step_id).toBe(a.step.step_id);
    expect(r.next.instruction).toContain('is not the open step');
    expect(await store.getLog()).toHaveLength(0);
  });

  it('saves a repeated report only once', async () => {
    const { call, store } = await withCourse();
    const a = await call('start_session', { mode: 'study' });
    const report = { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' };
    const first = await call('next_step', report);
    const again = await call('next_step', report);
    expect(again.step.step_id).toBe(first.step.step_id);
    expect(again.next.instruction).toMatch(/^This step was already saved/);
    expect(await store.getLog()).toHaveLength(1);
  });

  it('asks again when the result is missing', async () => {
    const { call, store } = await withCourse();
    const a = await call('start_session', { mode: 'study' });
    const r = await call('next_step', { session_id: a.session_id, step_id: a.step.step_id });
    expect(r.next.instruction).toMatch(/^Call next_step again for this step with: result/);
    expect(await store.getLog()).toHaveLength(0);
  });

  it('reminds about the open step in other tools', async () => {
    const { call } = await withCourse();
    await call('start_session', { mode: 'study' });
    const p = await call('get_progress');
    expect(p.next.instruction).toMatch(/^Reminder: step st_/);
  });

  it('lets the student stop: skipped with end_session closes the session', async () => {
    const { call, store } = await withCourse();
    const a = await call('start_session', { mode: 'study' });
    const r = await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'skipped', end_session: true });
    expect(r.step.kind).toBe('session_summary');
    expect((await store.getLog())[0]!.result).toBe('skipped');
    const b = await call('start_session', { mode: 'study' });
    expect(b.session_id).not.toBe(a.session_id);
  });

  it('expires a step left open for 6 hours', async () => {
    const { call, store, clock } = await withCourse();
    const a = await call('start_session', { mode: 'study' });
    clock.addHours(7);
    const b = await call('start_session', { mode: 'study' });
    expect(b.session_id).not.toBe(a.session_id);
    const log = await store.getLog();
    expect(log).toHaveLength(1);
    expect(log[0]!.result).toBe('expired');
    expect(schemaErrors('log-entry', log[0])).toBeNull();
    const late = await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' });
    expect(late.next.instruction).toContain('session is over');
  });
});

describe('confidence and hints', () => {
  it('asks confidence only on a topic the student got right before', async () => {
    const { call } = await withCourse();
    const knew = new Set<string>();
    let asked = 0;
    for (const length of [4, 8]) {
      let r = await call('start_session', { mode: 'study', length });
      while (r.step.kind === 'ask_question') {
        const tid = r.step.topic.id as string;
        expect(r.step.rules.ask_confidence).toBe(knew.has(tid));
        if (r.step.rules.ask_confidence) asked++;
        r = await call('next_step', { session_id: r.session_id, step_id: r.step.step_id, result: 'correct' });
        knew.add(tid);
      }
    }
    expect(asked).toBeGreaterThan(0);
  });
});

describe('challenge', () => {
  it('needs a scope', async () => {
    const { call } = await withCourse();
    const r = await call('start_session', { mode: 'challenge' });
    expect(r.next.instruction).toContain('needs a scope');
  });

  it('gives no hints but shows the right answer after each question', async () => {
    const { call } = await withCourse();
    const s = await call('start_session', { mode: 'challenge', scope: { weeks: [2] } });
    expect(s.plan).toContain('weeks 2');
    expect(s.step.rules.hints_allowed).toBe(0);
    expect(s.step.rules.feedback).toBe('immediate');
    expect(s.step.instruction).toContain('give the correct answer');
    const { summary, asked } = await finishSession(call, s, 'partly');
    expect(asked).toBe(2);
    expect(summary.step.summary.partly).toBe(2);
    expect(summary.next.instruction).toContain('suggest the next step');
  });
});

describe('solve', () => {
  it('guides, logs the solve line, then offers a similar question', async () => {
    const { call, store } = await withCourse();
    const noTopic = await call('start_session', { mode: 'solve', problem: { ref: 'Homework 2, Question 3' } });
    expect(noTopic.next.instruction).toContain('Price elasticity of demand');

    const a = await call('start_session', { mode: 'solve', problem: { ref: 'Homework 2, Question 3', topic: 'price elasticity' } });
    expect(a.step.kind).toBe('choose_solve_path');
    const b = await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, choice: 'guide' });
    expect(b.step.kind).toBe('guide_problem');
    expect(b.step.instruction).toContain('without giving the solution');
    const c = await call('next_step', { session_id: a.session_id, step_id: b.step.step_id, outcome: 'solved_with_hints', hints_used: 2 });
    expect(c.step.kind).toBe('ask_question');
    expect(c.step.topic.name).toBe('Price elasticity of demand');
    expect(c.step.instruction).toContain('not now');
    const d = await call('next_step', { session_id: a.session_id, step_id: c.step.step_id, result: 'skipped' });
    expect(d.step.kind).toBe('session_summary');

    const log = await store.getLog();
    expect(log.map((l) => l.kind)).toEqual(['solve', 'question']);
    expect(log[0]!.solve).toEqual({ problem_ref: 'Homework 2, Question 3', path: 'guide', outcome: 'solved_with_hints', hints_used: 2 });
    for (const line of log) expect(schemaErrors('log-entry', line)).toBeNull();
  });

  it('logs "explained" when the student wants the answer', async () => {
    const { call, store } = await withCourse();
    const a = await call('start_session', { mode: 'solve', problem: { ref: 'Homework 1, Question 1', topic: 'Demand curve' } });
    const b = await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, choice: 'answer' });
    expect(b.step.kind).toBe('explain_solution');
    await call('next_step', { session_id: a.session_id, step_id: b.step.step_id, done: true });
    expect((await store.getLog())[0]!.solve?.outcome).toBe('explained');
  });
});

describe('progress and profile', () => {
  it('moves a topic from new to solid over spaced days, and to shaky after a mistake', async () => {
    const { call, clock } = await withCourse();
    const stateOf = async (name: string) => {
      const p = await call('get_progress');
      return p.weeks.flatMap((w: Data) => w.topics).find((t: Data) => t.name === name).state;
    };
    const answer = async (result: string) => {
      const a = await call('start_session', { mode: 'challenge', scope: { weeks: [1] }, length: 1 });
      await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result });
    };
    expect(await stateOf('Demand curve')).toBe('new');
    await answer('correct'); // day 0
    expect(await stateOf('Demand curve')).toBe('learning');
    clock.addDays(1);
    await answer('correct'); // day 1
    clock.addDays(3);
    await answer('correct'); // day 4: gaps 1 then 3
    expect(await stateOf('Demand curve')).toBe('solid');
    clock.addDays(1);
    await answer('wrong');
    expect(await stateOf('Demand curve')).toBe('shaky');
  });

  it('lists confident mistakes and due topics', async () => {
    const { call, clock } = await withCourse();
    const a = await call('start_session', { mode: 'study', length: 1 });
    await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'wrong', confidence: 'sure', why_wrong: 'Drew the curve sloping up.' });
    clock.addDays(3);
    const p = await call('get_progress');
    expect(p.confident_mistakes.map((t: Data) => t.id)).toEqual([a.step.topic.id]);
    expect(p.due_today.map((t: Data) => t.id)).toContain(a.step.topic.id);
    // The next plan shows the memory, and the question on that topic brings the old mistake back.
    const next = await call('start_session', { mode: 'study', length: 2 });
    expect(next.plan).toContain('Last time the student had trouble with: Demand curve.');
    expect(next.plan).toContain('One topic is due for review today.');
    let r = next;
    while (r.step.topic.id !== a.step.topic.id) {
      r = await call('next_step', { session_id: r.session_id, step_id: r.step.step_id, result: 'correct' });
    }
    expect(r.next.instruction).toContain('Last time on this topic the student\'s mistake was: "Drew the curve sloping up."');
  });

  it('uses the student time zone for the study day', async () => {
    const { call, store, clock } = await withCourse();
    clock.t = new Date('2027-02-01T22:30:00Z');
    const bad = await call('set_profile', { timezone: 'Mars/Olympus' });
    expect(bad.saved).toBe(false);
    const ok = await call('set_profile', { timezone: 'Europe/Istanbul', length: 'short' });
    expect(ok.profile).toMatchObject({ timezone: 'Europe/Istanbul', length: 'short', style: 'examples' });
    expect(schemaErrors('profile', await store.getProfile())).toBeNull();
    const a = await call('start_session', { mode: 'study', length: 1 });
    await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' });
    expect((await store.getLog())[0]!.local_day).toBe('2027-02-02');
  });

  it('learn asks which topic when none is given', async () => {
    const { callExact } = await withCourse();
    const r = await callExact('start_session', { mode: 'learn' });
    expect(r.error).toBe('scope_required');
    expect(r.next.instruction).toContain('Demand curve');
  });

  it('asks for a course before anything else', async () => {
    const { call } = await connect();
    const r = await call('start_session', { mode: 'study' });
    expect(r.next.instruction).toContain('setup_course');
  });
});

describe('plan step', () => {
  it('tells the plan first and waits for a yes', async () => {
    const { callExact, store } = await withCourse();
    const r = await callExact('start_session', { mode: 'study' });
    expect(r.step.kind).toBe('confirm_plan');
    expect(r.next.instruction).toMatch(/^You lead this session like a tutor/);
    expect(r.next.instruction).toContain('study page');
    expect(r.next.instruction).toContain('End with "Ready?"');
    expect(await store.getLog()).toHaveLength(0);
  });

  it('a new week starts with a study page, then practice on those topics', async () => {
    const { callExact, store } = await withCourse();
    const r = await callExact('start_session', { mode: 'study' });
    const page = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    expect(page.step.kind).toBe('write_page');
    expect(page.next.instruction).toContain('HTML artifact');
    expect(page.next.instruction).toContain('Title: "Week 1 (Supply and demand)"');
    expect(page.next.instruction).toContain('"Demand curve" (Principles of Microeconomics, Chapter 3.1)');
    expect(page.next.instruction).toContain('Formulas');
    const q = await callExact('next_step', { session_id: r.session_id, step_id: page.step.step_id, done: true });
    expect(q.step.kind).toBe('ask_question');
    expect(q.step.topic.name).toBe('Demand curve');

    const log = await store.getLog();
    expect(log.map((l) => l.kind)).toEqual(['page', 'page']);
    for (const line of log) expect(schemaErrors('log-entry', line)).toBeNull();
  });

  it('does not make the page twice for the same topics', async () => {
    const { callExact } = await withCourse();
    const r = await callExact('start_session', { mode: 'study' });
    const page = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    const q = await callExact('next_step', { session_id: r.session_id, step_id: page.step.step_id, done: true });
    await callExact('next_step', { session_id: r.session_id, step_id: q.step.step_id, result: 'skipped', end_session: true });
    const again = await callExact('start_session', { mode: 'study' });
    expect(again.next.instruction).not.toContain('study page');
    const first = await callExact('next_step', { session_id: again.session_id, step_id: again.step.step_id, ready: true });
    expect(first.step.kind).toBe('ask_question');
  });

  it('skips the page when the student does not want it', async () => {
    const { callExact, store } = await withCourse();
    const r = await callExact('start_session', { mode: 'study' });
    const q = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true, skip_page: true });
    expect(q.step.kind).toBe('ask_question');
    expect(await store.getLog()).toHaveLength(0);
  });

  it('closes the session when the student wants something else', async () => {
    const { callExact } = await withCourse();
    const r = await callExact('start_session', { mode: 'study' });
    const no = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: false });
    expect(no.closed).toBe(true);
    expect(no.next.instruction).toContain('call start_session');
    const again = await callExact('start_session', { mode: 'challenge', scope: { weeks: [2] } });
    expect(again.session_id).not.toBe(r.session_id);
    expect(again.step.kind).toBe('confirm_plan');
    expect(again.next.instruction).not.toContain('study page');
  });

  it('asks for ready when it is missing', async () => {
    const { callExact } = await withCourse();
    const r = await callExact('start_session', { mode: 'study' });
    const again = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id });
    expect(again.next.instruction).toMatch(/^Call next_step again for this step with: ready/);
  });

  it('solve starts without a plan step', async () => {
    const { callExact } = await withCourse();
    const r = await callExact('start_session', { mode: 'solve', problem: { ref: 'Homework 1, Question 1', topic: 'Demand curve' } });
    expect(r.step.kind).toBe('choose_solve_path');
  });
});

describe('adaptive questions', () => {
  it('asks an easier question on a topic after a wrong answer', async () => {
    const { call } = await withCourse();
    const a = await call('start_session', { mode: 'challenge', scope: { weeks: [2] }, length: 1 });
    const first = a.step.question.difficulty;
    await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' });
    const b = await call('start_session', { mode: 'challenge', scope: { weeks: [2] }, length: 1 });
    expect(b.step.question.difficulty).toBe(Math.min(3, first + 1));
    await call('next_step', { session_id: b.session_id, step_id: b.step.step_id, result: 'wrong' });
    const c = await call('start_session', { mode: 'challenge', scope: { weeks: [2] }, length: 1 });
    expect(c.step.question.difficulty).toBe(b.step.question.difficulty - 1);
  });
});

describe('study with a scope', () => {
  it('"study week 2" opens with a page for week 2 and asks only week 2 topics', async () => {
    const { callExact, store } = await withCourse();
    const r = await callExact('start_session', { mode: 'study', scope: { weeks: [2] } });
    expect(r.plan).toContain('Week 2 (Elasticity) is new for the student');
    const page = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    expect(page.step.kind).toBe('write_page');
    let q = await callExact('next_step', { session_id: r.session_id, step_id: page.step.step_id, done: true });
    expect(q.step.topic.name).toBe('Price elasticity of demand');
    while (q.step.kind === 'ask_question') {
      expect(q.step.topic.week).toBe(2);
      q = await callExact('next_step', { session_id: r.session_id, step_id: q.step.step_id, result: 'correct' });
    }
    expect((await store.getLog()).filter((l) => l.kind === 'question')).toHaveLength(4);
  });
});

describe('progress page', () => {
  it('offers the page in chat and gives page instructions when asked', async () => {
    const { call } = await withCourse();
    const a = await call('start_session', { mode: 'challenge', scope: { weeks: [1] }, length: 1 });
    await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'wrong' });

    const chat = await call('get_progress');
    expect(chat.next.instruction).toContain('short table');
    expect(chat.next.instruction).toContain('see this as a page');
    // Only week 1 has been worked on, so week 2 is not counted against the student.
    expect(chat.current_week).toBe(1);
    expect(chat.totals).toEqual({ solid: 0, shaky: 0, learning: 1, new: 1 });
    expect(chat.upcoming_topics).toBe(2);
    expect(chat.catch_up).toEqual([]);
    expect(chat.weeks.map((w: { upcoming: boolean }) => w.upcoming)).toEqual([false, true]);
    expect(chat.next.instruction).toContain('not started yet');

    const page = await call('get_progress', { as_page: true });
    expect(page.next.instruction).toContain('HTML artifact');
    expect(page.next.instruction).toContain('one horizontal stacked bar per week');
    expect(page.next.instruction).toContain('fit one screen');
    expect(page.totals).toEqual(chat.totals);
    expect(page).toHaveProperty('next_exam');
  });
});

describe('current week without dates', () => {
  it('is at least the latest week the student has worked on', async () => {
    const { call } = await withCourse();
    const a = await call('start_session', { mode: 'study', scope: { weeks: [2] }, length: 1 });
    await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' });
    const p = await call('get_progress');
    expect(p.current_week).toBe(2);
    expect(p.upcoming_topics).toBe(0);
    // Week 1 was covered in class but never practised: that is the gap to close.
    expect(p.catch_up).toEqual([{ week: 1, title: 'Supply and demand', untouched_topics: 2 }]);
    expect(p.next.instruction).toContain('Earlier weeks are expected to be known by now');
  });
});

describe('dates the syllabus does not give', () => {
  it('asks once for the term start and exam dates, then takes them without the map', async () => {
    const t = await connect();
    const { assessments: _a, ...noExams } = MICRO_COURSE as Record<string, unknown>;
    const bare = { ...noExams, weeks: (MICRO_COURSE.weeks as { starts_on?: string }[]).map(({ starts_on: _s, ...w }) => w) };
    const saved = await t.call('setup_course', { course: bare });
    expect(saved.missing_dates).toEqual(['the date classes started (the first day of week 1)', 'the midterm and final exam dates']);
    expect(saved.next.instruction).toContain('ask one short question');
    expect(saved.next.instruction).toContain('dates only');

    const dated = await t.call('setup_course', {
      course_id: saved.course_id,
      dates: { term_start: '2027-01-18', assessments: [{ name: 'Midterm', date: '2027-02-20' }] },
    });
    expect(dated.missing_dates).toEqual([]);
    // The clock is at 2027-02-01: two weeks after the start, so week 2 even with nothing practised.
    expect(dated.current_week).toBe(2);
    const map = await t.store.getMap();
    expect(map.courses[0]!.weeks.map((w) => w.starts_on)).toEqual(['2027-01-18', '2027-01-25']);
    expect(map.courses[0]!.assessments).toEqual([{ name: 'Midterm', date: '2027-02-20', weeks: [1, 2] }]);
    expect(schemaErrors('map', map)).toBeNull();

    // Sending the map again without dates keeps them.
    await t.call('setup_course', { course_id: saved.course_id, course: bare });
    const after = await t.store.getMap();
    expect(after.courses[0]!.weeks[0]!.starts_on).toBe('2027-01-18');
    expect(after.courses[0]!.assessments![0]!.date).toBe('2027-02-20');
  });
});

describe('stopping and changing course mid-way', () => {
  it('a plan that was only shown does not block a new session', async () => {
    const { callExact } = await withCourse();
    const a = await callExact('start_session', { mode: 'study' });
    const b = await callExact('start_session', { mode: 'challenge', scope: { weeks: [1] } });
    expect(b.session_id).not.toBe(a.session_id);
    expect(b.step.kind).toBe('confirm_plan');
  });

  it('end_session alone closes an open question as skipped, and an unread page is offered again', async () => {
    const { callExact, store } = await withCourse();
    const a = await callExact('start_session', { mode: 'study' });
    const page = await callExact('next_step', { session_id: a.session_id, step_id: a.step.step_id, ready: true });
    const stop = await callExact('next_step', { session_id: a.session_id, step_id: page.step.step_id, end_session: true });
    expect(stop.step.kind).toBe('session_summary');
    expect(await store.getLog()).toHaveLength(0);
    const again = await callExact('start_session', { mode: 'study' });
    expect(again.next.instruction).toContain('study page');

    const q = await callExact('next_step', { session_id: again.session_id, step_id: again.step.step_id, ready: true, skip_page: true });
    const end = await callExact('next_step', { session_id: again.session_id, step_id: q.step.step_id, end_session: true });
    expect(end.step.kind).toBe('session_summary');
    expect((await store.getLog()).map((l) => l.result)).toEqual(['skipped']);
  });
});

describe('learn', () => {
  it('teaches one topic: plan, page, then three questions from easy to hard', async () => {
    const { callExact, store } = await withCourse();
    const map = await store.getMap();
    const topic = map.courses[0]!.weeks[1]!.topics[1]!; // Income elasticity, no book exercises
    const r = await callExact('start_session', { mode: 'learn', scope: { topic_ids: [topic.id] } });
    expect(r.step.kind).toBe('confirm_plan');
    expect(r.plan).toContain('You teach "Income elasticity"');
    expect(r.plan).toContain('3 practice questions, from easy to hard');

    const page = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true });
    expect(page.step.kind).toBe('write_page');
    expect(page.next.instruction).toContain('Title: "Income elasticity"');

    let q = await callExact('next_step', { session_id: r.session_id, step_id: page.step.step_id, done: true });
    const levels: number[] = [];
    while (q.step.kind === 'ask_question') {
      levels.push(q.step.question.difficulty);
      q = await callExact('next_step', { session_id: r.session_id, step_id: q.step.step_id, result: 'correct' });
    }
    expect(levels).toEqual([1, 2, 3]);
    const log = await store.getLog();
    expect(log.map((l) => l.kind)).toEqual(['page', 'question', 'question', 'question']);
    for (const line of log) expect(schemaErrors('log-entry', line)).toBeNull();
  });

  it('stays at the same level after a wrong answer', async () => {
    const { callExact, store } = await withCourse();
    const topic = (await store.getMap()).courses[0]!.weeks[1]!.topics[1]!;
    const r = await callExact('start_session', { mode: 'learn', scope: { topic_ids: [topic.id] } });
    const q1 = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true, skip_page: true });
    const q2 = await callExact('next_step', { session_id: r.session_id, step_id: q1.step.step_id, result: 'correct' });
    const q3 = await callExact('next_step', { session_id: r.session_id, step_id: q2.step.step_id, result: 'wrong' });
    expect([q1, q2, q3].map((q) => q.step.question.difficulty)).toEqual([1, 2, 1]);
  });
});

describe('end of session', () => {
  it('suggests catching up on an earlier week that was never practised', async () => {
    const { call } = await withCourse();
    const a = await call('start_session', { mode: 'study', scope: { weeks: [2] }, length: 1 });
    const s = await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' });
    expect(s.step.kind).toBe('session_summary');
    expect(s.next.instruction).toContain('Suggest they say "study week 1"');
  });

  it('suggests going on with this week when it still has new topics', async () => {
    const { call } = await withCourse();
    const a = await call('start_session', { mode: 'study', length: 1 });
    const s = await call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'correct' });
    expect(s.next.instruction).toContain('Week 1 still has 1 new topic');
  });
});

describe('progress page drawn by the server (MCP Apps)', () => {
  it('get_progress points to the page, and the page is served as an app', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    const meta = tools.find((t) => t.name === 'get_progress')!._meta as Record<string, { resourceUri?: string }>;
    expect(meta.ui!.resourceUri).toBe('ui://kavra-study/progress.html');
    const page = await client.readResource({ uri: 'ui://kavra-study/progress.html' });
    const content = page.contents[0] as { mimeType: string; text: string };
    expect(content.mimeType).toBe('text/html;profile=mcp-app');
    expect(content.text).toContain('ui/initialize');
    expect(content.text).toContain('ui/notifications/tool-result');
  });

  it('a client that shows pages gets a short comment instruction; others get the table', async () => {
    const withPages = await connect({ pages: true });
    await withPages.call('setup_course', { course: MICRO_COURSE });
    const shown = await withPages.call('get_progress');
    expect(shown.next.instruction).toMatch(/^The student already sees the progress page/);

    const plain = await connect();
    await plain.call('setup_course', { course: MICRO_COURSE });
    expect((await plain.call('get_progress')).next.instruction).toContain('short table');
  });

  it('carries the last session and the next step for the page', async () => {
    const t = await connect({ pages: true });
    await t.call('setup_course', { course: MICRO_COURSE });
    const a = await t.call('start_session', { mode: 'study', length: 2 });
    let r = await t.call('next_step', { session_id: a.session_id, step_id: a.step.step_id, result: 'wrong' });
    r = await t.call('next_step', { session_id: a.session_id, step_id: r.step.step_id, result: 'correct' });
    expect(r.step.kind).toBe('session_summary');
    expect(r.next.instruction).toContain('call get_progress');
    const p = await t.call('get_progress');
    expect(p.last_session).toMatchObject({ today: true, answered: 2, correct: 1, wrong: 1, review: ['Demand curve'] });
    expect(p.next_step.say).toBe('study');
  });
});

describe('edge cases found end to end', () => {
  it('a study session on a week with one new topic still asks three questions', async () => {
    const { callExact, store } = await withCourse();
    const map = await store.getMap();
    const one = { ...map.courses[0]!, weeks: [{ ...map.courses[0]!.weeks[0]!, topics: [map.courses[0]!.weeks[0]!.topics[0]!] }] };
    await store.saveCourse(one);
    const r = await callExact('start_session', { mode: 'study' });
    let q = await callExact('next_step', { session_id: r.session_id, step_id: r.step.step_id, ready: true, skip_page: true });
    let asked = 0;
    while (q.step.kind === 'ask_question') {
      asked++;
      q = await callExact('next_step', { session_id: r.session_id, step_id: q.step.step_id, result: 'correct' });
    }
    expect(asked).toBe(3);
  });
});

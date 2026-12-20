import { describe, expect, it } from 'vitest';
import { CHAPTER_COURSE, connect } from './helpers.js';

describe('a scope the student names is covered in full', () => {
  it('"study weeks 6 and 7" asks about every topic of both weeks, the earlier week first', async () => {
    const t = await connect();
    await t.call('setup_course', { course: CHAPTER_COURSE });
    let q = await t.call('start_session', { mode: 'study', scope: { weeks: [6, 7] } });
    expect(q.plan).not.toContain('Not in this session');
    const asked: string[] = [];
    while (q.step.kind === 'ask_question') {
      asked.push(q.step.topic.name);
      q = await t.call('next_step', { session_id: q.session_id, step_id: q.step.step_id, result: 'correct' });
    }
    expect(new Set(asked).size).toBe(9);
    expect(asked.slice(0, 3)).toEqual(['Strategies', 'Subgames', 'Backward induction']);
  });

  it('says which topics do not fit instead of dropping them silently', async () => {
    const t = await connect();
    await t.call('setup_course', { course: CHAPTER_COURSE });
    const r = await t.callExact('start_session', { mode: 'study', scope: { weeks: [6, 7] }, length: 7 });
    expect(r.plan).toContain('Not in this session: Bargaining, Centipede');
  });

  it('with two courses, does not make the model ask again when the student named one', async () => {
    const t = await connect();
    await t.call('setup_course', { course: CHAPTER_COURSE });
    await t.call('setup_course', { course: { ...CHAPTER_COURSE, name: 'Econometrics' } });
    const r = await t.callExact('start_session', { mode: 'study' });
    expect(r.error).toBe('which_course');
    expect(r.next.instruction).toContain('without asking');
  });

  it('tells the model to speak English unless the student or the material says otherwise', async () => {
    const t = await connect();
    const rules = t.client.getInstructions();
    expect(rules).toContain('Speak English by default');
    expect(rules).toContain('course material is in another language');
  });

  it('without a scope, new topics still come one week at a time', async () => {
    const t = await connect();
    await t.call('setup_course', { course: CHAPTER_COURSE });
    const r = await t.callExact('start_session', { mode: 'study' });
    expect(r.plan).toContain('Week 7 (Extensive form II) is new');
  });
});

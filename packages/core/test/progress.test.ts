import { describe, expect, it } from 'vitest';
import { examDay } from '../src/course.js';
import { shouldAskConfidence, topicView } from '../src/progress.js';
import { adaptDifficulty } from '../src/steps.js';
import type { LogEntry } from '../src/types.js';

let n = 0;
function line(day: string, result: LogEntry['result'], extra: Partial<LogEntry> = {}): LogEntry {
  n++;
  return {
    schema_version: 1,
    id: `lg_${String(n).padStart(4, '0')}`,
    at: `${day}T10:${String(n % 60).padStart(2, '0')}:00Z`,
    local_day: day,
    course_id: 'cr_test',
    topic_id: 'tp_test',
    session_id: 'se_test',
    mode: 'study',
    kind: 'question',
    question: { origin: 'book', ref: 'Ex 1', difficulty: 2 },
    result,
    hints_used: 0,
    answer_shown: false,
    ...extra,
  };
}
const at = (day: string) => new Date(`${day}T12:00:00Z`);

describe('topic state', () => {
  it('is new with no counted lines, even if skipped or expired', () => {
    expect(topicView([line('2027-02-01', 'skipped'), line('2027-02-01', 'expired')], at('2027-02-01')).state).toBe('new');
  });

  it('a pretest moves a topic out of new but does not schedule it', () => {
    const v = topicView([line('2027-02-01', 'wrong', { question: { origin: 'book', difficulty: 1, pretest: true } })], at('2027-02-01'));
    expect(v.state).toBe('learning');
    expect(v.due).toBeNull();
  });

  it('three right answers on the same day are not solid', () => {
    const d = '2027-02-01';
    expect(topicView([line(d, 'correct'), line(d, 'correct'), line(d, 'correct')], at(d)).state).toBe('learning');
  });

  it('needs growing gaps: days 1, 3, 4 are not solid, days 1, 2, 5 are', () => {
    const notGrowing = [line('2027-02-01', 'correct'), line('2027-02-03', 'correct'), line('2027-02-04', 'correct')];
    expect(topicView(notGrowing, at('2027-02-04')).state).toBe('learning');
    const growing = [line('2027-02-01', 'correct'), line('2027-02-02', 'correct'), line('2027-02-05', 'correct')];
    expect(topicView(growing, at('2027-02-05')).state).toBe('solid');
  });

  it('answers with hints or a shown answer do not count as fully correct', () => {
    const lines = [
      line('2027-02-01', 'correct'),
      line('2027-02-02', 'correct', { hints_used: 1 }),
      line('2027-02-05', 'correct', { answer_shown: true }),
    ];
    expect(topicView(lines, at('2027-02-05')).state).not.toBe('solid');
  });

  it('is solid only if it will still be remembered on the exam day', () => {
    const spaced = [line('2027-02-01', 'correct'), line('2027-02-02', 'correct'), line('2027-02-05', 'correct')];
    // Midterm five weeks later: likely remembered.
    const midterm = topicView(spaced, at('2027-02-06'), '2027-03-10');
    expect(midterm.state).toBe('solid');
    expect(midterm.retrievability_at_exam).toBeGreaterThanOrEqual(0.8);
    // Final three and a half months later: needs more reviews first.
    const final = topicView(spaced, at('2027-02-06'), '2027-05-20');
    expect(final.state).toBe('learning');
    expect(final.retrievability_at_exam).toBeLessThan(0.8);
  });

  it('falls to shaky after a mistake, or when its review day has passed', () => {
    const solid = [line('2027-02-01', 'correct'), line('2027-02-02', 'correct'), line('2027-02-05', 'correct')];
    expect(topicView([...solid, line('2027-02-06', 'partly')], at('2027-02-06'), '2027-03-10').state).toBe('shaky');
    const view = topicView(solid, at('2027-02-06'), '2027-05-20');
    expect(topicView(solid, new Date(`${view.due}T12:00:00Z`), '2027-05-20').state).toBe('learning');
    const dayAfterDue = new Date(Date.parse(`${view.due}T12:00:00Z`) + 86_400_000);
    expect(topicView(solid, dayAfterDue, '2027-05-20').state).toBe('shaky');
  });

  it('flags a confident mistake', () => {
    expect(topicView([line('2027-02-01', 'wrong', { confidence: 'sure' })], at('2027-02-01')).confident_mistake).toBe(true);
  });
});

describe('confidence question', () => {
  it('is asked only on a topic that was fully right before', () => {
    expect(shouldAskConfidence([])).toBe(false);
    expect(shouldAskConfidence([line('2027-02-01', 'wrong')])).toBe(false);
    expect(shouldAskConfidence([line('2027-02-01', 'correct', { hints_used: 1 })])).toBe(false);
    expect(shouldAskConfidence([line('2027-02-01', 'correct')])).toBe(true);
    expect(shouldAskConfidence([line('2027-02-01', 'correct'), line('2027-02-02', 'wrong')])).toBe(true);
  });
});

describe('adaptive difficulty', () => {
  const q = (result: LogEntry['result'], difficulty: number, extra: Partial<LogEntry> = {}) =>
    line('2027-02-01', result, { question: { origin: 'generated', difficulty }, ...extra });

  it('starts from the base on a topic not asked before', () => {
    expect(adaptDifficulty(2, [])).toBe(2);
  });
  it('goes one easier after a wrong answer and one harder after a clean right one', () => {
    expect(adaptDifficulty(2, [q('wrong', 3)])).toBe(2);
    expect(adaptDifficulty(2, [q('wrong', 1)])).toBe(1);
    expect(adaptDifficulty(1, [q('correct', 2)])).toBe(3);
    expect(adaptDifficulty(1, [q('correct', 2, { hints_used: 1 })])).toBe(2);
    expect(adaptDifficulty(1, [q('partly', 2)])).toBe(2);
  });
  it('a wrong answer just before, on another topic, makes the next one easier', () => {
    const other = { ...q('wrong', 3), topic_id: 'tp_other' };
    expect(adaptDifficulty(2, [], other)).toBe(1);
    expect(adaptDifficulty(3, [q('correct', 3)], other)).toBe(2);
  });
});

describe('exam day', () => {
  const course = {
    id: 'cr_test',
    name: 'Micro',
    sources: [],
    assessments: [
      { name: 'Midterm', date: '2027-03-10', weeks: [1, 2, 3, 4, 5, 6] },
      { name: 'Final', date: '2027-05-20', weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] },
    ],
    weeks: [{ number: 1, topics: [] }, { number: 9, topics: [] }],
  };

  it('is the midterm before it, the final after it, and the final for later weeks', () => {
    expect(examDay(course, 1, '2027-02-10')).toBe('2027-03-10');
    expect(examDay(course, 1, '2027-03-11')).toBe('2027-05-20');
    expect(examDay(course, 9, '2027-02-10')).toBe('2027-05-20');
  });

  it('without dates, is 14 weeks after the course was added', () => {
    const undated = { id: 'cr_x', name: 'X', sources: [], created_at: '2027-02-01T09:00:00Z', weeks: [{ number: 1, topics: [] }] };
    expect(examDay(undated, 1, '2027-02-10')).toBe('2027-05-10');
  });

  it('never lies in the past', () => {
    expect(examDay(course, 1, '2027-06-01')).toBe('2027-06-01');
  });
});

// Everything computed from the Log: spaced repetition, topic states, when to ask for confidence.
// Rules: docs/data-schema.md, "Hesaplanan değerler".

import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';
import type { LogEntry, TopicState } from './types.js';
import { daysBetween } from './util.js';

const scheduler = fsrs(generatorParameters({ enable_fuzz: false, enable_short_term: false }));

/** A topic is Solid when it will most likely still be remembered on its exam day. */
export const EXAM_RETRIEVABILITY = 0.8;

/** How a counted line reads for grading. Solve outcomes map onto question results. */
type Effective = { result: 'correct' | 'partly' | 'wrong'; full: boolean; grade: Grade };

/** Lines that count at all. Skipped, expired, pages and stopped solves do not. */
export function isCounted(line: LogEntry): boolean {
  if (line.kind === 'question') return line.result !== 'skipped' && line.result !== 'expired';
  if (line.kind === 'solve') return line.solve?.outcome !== 'stopped';
  return false;
}

function isPretest(line: LogEntry): boolean {
  return line.kind === 'question' && line.question?.pretest === true;
}

function effective(line: LogEntry): Effective | null {
  if (line.kind === 'question') {
    if (line.answer_shown) return { result: 'wrong', full: false, grade: Rating.Again };
    switch (line.result) {
      case 'correct':
        if ((line.hints_used ?? 0) > 0) return { result: 'correct', full: false, grade: Rating.Hard };
        return {
          result: 'correct',
          full: true,
          grade: line.mode === 'challenge' ? Rating.Easy : Rating.Good,
        };
      case 'partly':
        return { result: 'partly', full: false, grade: Rating.Hard };
      case 'wrong':
        return { result: 'wrong', full: false, grade: Rating.Again };
      default:
        return null;
    }
  }
  if (line.kind === 'solve' && line.solve) {
    switch (line.solve.outcome) {
      case 'solved_alone':
        return { result: 'correct', full: true, grade: Rating.Good };
      case 'solved_with_hints':
        return { result: 'partly', full: false, grade: Rating.Hard };
      case 'explained':
      case 'asked_show_me':
        return { result: 'wrong', full: false, grade: Rating.Again };
      default:
        return null;
    }
  }
  return null;
}

export interface TopicView {
  state: TopicState;
  /** Next review day (YYYY-MM-DD), or null for a topic never graded. */
  due: string | null;
  retrievability: number | null;
  /** The day the topic must be remembered on: its next exam, or the end of the term. */
  exam_day: string | null;
  /** Chance of remembering the topic on exam_day (0-1). */
  retrievability_at_exam: number | null;
  /** The last graded line was a confident mistake (Sure + Wrong). */
  confident_mistake: boolean;
  last_asked_at: string | null;
}

/**
 * Computes a topic's state from its log lines.
 * `lines` must belong to one topic, in any order. `examDay` is the day it must be remembered on
 * (see examDay in course.ts); without one, today counts.
 */
export function topicView(lines: LogEntry[], now: Date, examDay: string | null = null): TopicView {
  const counted = lines.filter(isCounted).sort((a, b) => a.at.localeCompare(b.at));
  const graded = counted.filter((l) => !isPretest(l));
  const lastAsked = lines.filter((l) => l.kind === 'question').map((l) => l.at).sort().at(-1) ?? null;

  if (counted.length === 0) {
    return {
      state: 'new',
      due: null,
      retrievability: null,
      exam_day: examDay,
      retrievability_at_exam: null,
      confident_mistake: false,
      last_asked_at: lastAsked,
    };
  }

  // Spaced repetition: only the first graded line of each day enters FSRS.
  let card: Card | null = null;
  const seenDays = new Set<string>();
  for (const line of graded) {
    if (seenDays.has(line.local_day)) continue;
    const eff = effective(line);
    if (!eff) continue;
    seenDays.add(line.local_day);
    const at = new Date(line.at);
    card = scheduler.next(card ?? createEmptyCard(at), at, eff.grade).card;
  }
  const retrievability = card ? scheduler.retrievability(card, now) : null;
  const due = card ? card.due.toISOString().slice(0, 10) : null;
  const examTime = examDay ? new Date(`${examDay}T12:00:00Z`) : now;
  const atExam = card ? scheduler.retrievability(card, examTime > now ? examTime : now) : null;
  const today = now.toISOString().slice(0, 10);

  const lastLine = graded.at(-1);
  const last = lastLine ? effective(lastLine) : null;
  const confident_mistake = lastLine?.confidence === 'sure' && last?.result === 'wrong';
  const base = { due, retrievability, exam_day: examDay, retrievability_at_exam: atExam, confident_mistake, last_asked_at: lastAsked };

  // Solid: three different days fully correct, gaps growing, nothing wrong since,
  // and likely still remembered on the exam day.
  const fullLines = graded.filter((l) => effective(l)?.full);
  const fullDays = [...new Set(fullLines.map((l) => l.local_day))].sort();
  const d3 = fullDays.at(-1);
  if (d3 && atExam !== null && atExam >= EXAM_RETRIEVABILITY) {
    const lastFull = fullLines.at(-1)!;
    const failedSince = graded.some((l) => l.at > lastFull.at && effective(l)?.result !== 'correct');
    const earlier = fullDays.slice(0, -1);
    let spaced = false;
    for (let i = 0; i < earlier.length && !spaced; i++) {
      for (let j = i + 1; j < earlier.length && !spaced; j++) {
        const gap1 = daysBetween(earlier[i]!, earlier[j]!);
        const gap2 = daysBetween(earlier[j]!, d3);
        if (gap1 >= 1 && gap2 > gap1) spaced = true;
      }
    }
    if (spaced && !failedSince) return { state: 'solid', ...base };
  }

  // Shaky: was fully correct once, but the last answer was wrong or partly, or its review day has passed.
  if (fullLines.length > 0) {
    const fading = due !== null && due < today;
    if (fading || last?.result === 'wrong' || last?.result === 'partly') return { state: 'shaky', ...base };
  }

  return { state: 'learning', ...base };
}

/**
 * Ask "how sure are you" only on a topic the student has already got fully right before.
 * That is where a confident mistake tells us something; on new topics the question is just noise.
 */
export function shouldAskConfidence(lines: LogEntry[]): boolean {
  return lines.some((l) => isCounted(l) && !isPretest(l) && effective(l)?.full === true);
}

export function isDue(view: TopicView, today: string): boolean {
  return view.state !== 'new' && view.due !== null && view.due <= today;
}

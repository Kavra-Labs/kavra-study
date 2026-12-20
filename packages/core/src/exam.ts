// Exam prep: what a study session does when an exam is a few days away.
// Quick check on every topic, then a study page and practice on the weak ones, then a short mock quiz.

import { activeTopics } from './course.js';
import type { Assessment, Course, LogEntry } from './types.js';
import { daysBetween } from './util.js';

export const EXAM_SOON_DAYS = 3;
export const MAX_CHECK = 10;
/** High enough for a whole chapter: what the plan promises must be taught in the same session. */
export const MAX_REPAIR = 15;
export const MOCK_LENGTH = 4;

export type ExamPhase = 'check' | 'repair' | 'mock';

const HOMEWORK = /\b(home ?work|assignment|problem set|project|paper|essay|presentation)\b/i;

/** The nearest exam in the next few days that covers topics on the map. Homework deadlines do not count. */
export function examSoon(course: Course, today: string): (Assessment & { date: string; days: number }) | null {
  const known = new Set(activeTopics(course).map((t) => t.week));
  const [next] = (course.assessments ?? [])
    .filter((a): a is Assessment & { date: string } => Boolean(a.date) && !HOMEWORK.test(a.name) && a.weeks.some((w) => known.has(w)))
    .map((a) => ({ ...a, days: daysBetween(today, a.date) }))
    .filter((a) => a.days >= 0 && a.days <= EXAM_SOON_DAYS)
    .sort((a, b) => a.days - b.days);
  return next ?? null;
}

export function inDays(days: number): string {
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

function lastAnswer(log: LogEntry[], courseId: string, topicId: string): LogEntry | undefined {
  return log
    .filter((l) => l.course_id === courseId && l.topic_id === topicId && l.kind === 'question')
    .filter((l) => l.result === 'correct' || l.result === 'partly' || l.result === 'wrong')
    .sort((a, b) => a.at.localeCompare(b.at))
    .at(-1);
}

/** Topics to check: not answered in the last few days. Stressed topics first when there are too many. */
export function topicsToCheck(course: Course, log: LogEntry[], topicIds: string[], today: string): string[] {
  const stressed = new Set(activeTopics(course).filter((t) => t.topic.emphasis?.level === 'stressed').map((t) => t.topic.id));
  const open = topicIds.filter((id) => {
    const last = lastAnswer(log, course.id, id);
    return !last || daysBetween(last.local_day, today) > EXAM_SOON_DAYS;
  });
  const chosen = new Set([...open].sort((a, b) => Number(stressed.has(b)) - Number(stressed.has(a))).slice(0, MAX_CHECK));
  return open.filter((id) => chosen.has(id));
}

/** Topics whose last answer was not right without help, or that were never answered. */
export function weakTopics(course: Course, log: LogEntry[], topicIds: string[]): string[] {
  return topicIds.filter((id) => {
    const last = lastAnswer(log, course.id, id);
    return !last || last.result !== 'correct' || Boolean(last.hints_used) || Boolean(last.answer_shown);
  });
}

/** What to repair today: topics answered wrong before topics never asked, then in course order. */
export function topicsToRepair(course: Course, log: LogEntry[], topicIds: string[]): string[] {
  const weak = weakTopics(course, log, topicIds);
  const asked = (id: string) => Boolean(lastAnswer(log, course.id, id));
  const chosen = new Set([...weak].sort((a, b) => Number(asked(b)) - Number(asked(a))).slice(0, MAX_REPAIR));
  return weak.filter((id) => chosen.has(id));
}

/** Mock quiz topics: the repaired ones are tested again, the rest fills up. Repaired ones come last, so time passes in between. */
export function mockTopics(topicIds: string[], repaired: string[]): string[] {
  // More repaired topics than questions: spread over all of them, not only the first ones.
  const step = Math.max(1, repaired.length / MOCK_LENGTH);
  const again = Array.from({ length: Math.min(MOCK_LENGTH, repaired.length) }, (_, i) => repaired[Math.floor((i + 1) * step) - 1]!);
  const others = topicIds.filter((id) => !repaired.includes(id)).slice(0, MOCK_LENGTH - again.length);
  return [...others, ...again];
}

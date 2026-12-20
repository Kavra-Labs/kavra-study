// Which topics a study session asks about. Rules: docs/data-schema.md, section 7.
// The weights are a first guess; the test harness will tune them.

import { activeTopics, examDay } from './course.js';
import { isDue, topicView, type TopicView } from './progress.js';
import type { Course, LogEntry, Profile } from './types.js';
import { daysBetween } from './util.js';

export const DEFAULT_STUDY_LENGTH = 10;
const ASSESSMENT_WINDOW_DAYS = 14;

export function studyLength(profile: Profile, requested?: number): number {
  if (requested) return requested;
  if (profile.push === 'gentle') return DEFAULT_STUDY_LENGTH - 2;
  if (profile.push === 'hard') return DEFAULT_STUDY_LENGTH + 2;
  return DEFAULT_STUDY_LENGTH;
}

export function topicViews(course: Course, log: LogEntry[], now: Date, today: string): Map<string, TopicView> {
  const byTopic = new Map<string, LogEntry[]>();
  for (const l of log) {
    if (l.course_id !== course.id) continue;
    (byTopic.get(l.topic_id) ?? byTopic.set(l.topic_id, []).get(l.topic_id)!).push(l);
  }
  const views = new Map<string, TopicView>();
  for (const { topic, week } of activeTopics(course)) {
    views.set(topic.id, topicView(byTopic.get(topic.id) ?? [], now, examDay(course, week, today)));
  }
  return views;
}

/** Ordered topic ids for a study session. */
export function selectStudyTopics(
  course: Course,
  views: Map<string, TopicView>,
  today: string,
  length: number,
  /** The week the student is in. Topics of later weeks are not asked. */
  week: number,
  /** The student named the weeks or topics: every new topic in `course` counts, not only this week's. */
  scoped = false,
): string[] {
  const topics = activeTopics(course);
  const examWeeks = new Set(
    (course.assessments ?? [])
      .filter((a) => a.date && daysBetween(today, a.date) >= 0 && daysBetween(today, a.date) <= ASSESSMENT_WINDOW_DAYS)
      .flatMap((a) => a.weeks),
  );
  const view = (id: string) => views.get(id)!;

  // 1. Due reviews, confident mistakes first, then the most overdue.
  const due = topics
    .filter((t) => isDue(view(t.topic.id), today))
    .sort(
      (a, b) =>
        Number(view(b.topic.id).confident_mistake) - Number(view(a.topic.id).confident_mistake) ||
        Number(examWeeks.has(b.week)) - Number(examWeeks.has(a.week)) ||
        (view(a.topic.id).due ?? '').localeCompare(view(b.topic.id).due ?? ''),
    );
  // 2. This week's new topics, stressed ones first. With a scope: all its new topics, earlier weeks first,
  // because later weeks build on them.
  const rank = { stressed: 0, mentioned: 1, normal: 2 } as const;
  const fresh = topics
    .filter((t) => (scoped || t.week === week) && view(t.topic.id).state === 'new')
    .sort((a, b) => a.week - b.week || rank[a.topic.emphasis?.level ?? 'normal'] - rank[b.topic.emphasis?.level ?? 'normal']);
  // 3. Earlier weeks for mixing: exam weeks first, then the topic asked longest ago.
  const mixing = topics
    .filter((t) => t.week <= week)
    .sort(
      (a, b) =>
        Number(examWeeks.has(b.week)) - Number(examWeeks.has(a.week)) ||
        (view(a.topic.id).last_asked_at ?? '').localeCompare(view(b.topic.id).last_asked_at ?? '') ||
        a.week - b.week,
    );

  const order: string[] = [];
  for (const t of [...due, ...fresh, ...mixing]) if (!order.includes(t.topic.id)) order.push(t.topic.id);
  if (order.length === 0) return [];

  // Fewer topics than questions: go round again, never the same topic twice in a row.
  const queue = order.slice(0, length);
  if (order.length >= 2) {
    let i = 0;
    while (queue.length < length && i < order.length) {
      const next = order[i++]!;
      if (queue.at(-1) !== next) queue.push(next);
    }
  }
  return queue;
}

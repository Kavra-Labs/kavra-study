// Course map: checking what the model sends, keeping topic ids stable, finding topics.

import type { Course, LogEntry, Source, Topic, Week } from './types.js';
import { newId } from './util.js';

/** What the model sends to setup_course. Same as a Course, but ids of the course and topics are optional. */
export interface CourseInput {
  name: string;
  code?: string;
  term?: string;
  sources: Source[];
  assessments?: Course['assessments'];
  weeks: { number: number; title?: string; starts_on?: string; topics: (Omit<Topic, 'id'> & { id?: string })[] }[];
}

/** Problems the model can fix. Returned as a correction instruction, not an error. */
export function checkCourse(input: CourseInput): string[] {
  const problems: string[] = [];
  const sourceIds = new Set<string>();
  for (const s of input.sources) {
    if (sourceIds.has(s.id)) problems.push(`Source id "${s.id}" is used twice. Give each source its own id.`);
    sourceIds.add(s.id);
  }
  const weekNumbers = new Set<number>();
  const topicNames = new Map<string, number>();
  for (const w of input.weeks) {
    if (weekNumbers.has(w.number)) problems.push(`Week ${w.number} appears twice. Merge them into one week.`);
    weekNumbers.add(w.number);
    if (w.topics.length === 0) problems.push(`Week ${w.number} has no topics. Add its topics or leave the week out.`);
    for (const t of w.topics) {
      const key = t.name.trim().toLowerCase();
      const seen = topicNames.get(key);
      if (seen !== undefined) {
        problems.push(`Topic "${t.name}" appears in week ${seen} and week ${w.number}. Keep it in one week only.`);
      } else topicNames.set(key, w.number);
      for (const ref of [...(t.locations ?? []), ...(t.exercises ?? [])]) {
        if (!sourceIds.has(ref.source_id)) {
          problems.push(`Topic "${t.name}" points to source "${ref.source_id}", which is not in the sources list.`);
        }
      }
    }
  }
  return problems;
}

/** A course the student already has: same name or same code, unless the two terms differ. */
export function sameCourse(input: { name: string; code?: string; term?: string }, courses: Course[]): Course | null {
  const norm = (s?: string) => (s ?? '').trim().toLowerCase();
  return (
    courses.find((c) => {
      if (norm(c.term) && norm(input.term) && norm(c.term) !== norm(input.term)) return false;
      return norm(c.name) === norm(input.name) || (norm(input.code) !== '' && norm(c.code) === norm(input.code));
    }) ?? null
  );
}

/**
 * Builds the course to save. An update that says nothing about a topic's locations, exercises or emphasis
 * keeps what was there; an empty list removes it. Topic ids are permanent: a topic keeps its id when the map is updated,
 * matched by id or else by name. A topic left out of the new map is kept as archived if the log refers to it.
 */
export function mergeCourse(input: CourseInput, old: Course | null, log: LogEntry[], now: Date): Course {
  const oldTopics = new Map<string, { topic: Topic; week: number }>();
  for (const w of old?.weeks ?? []) for (const t of w.topics) oldTopics.set(t.id, { topic: t, week: w.number });
  const byName = new Map([...oldTopics.values()].map((o) => [o.topic.name.trim().toLowerCase(), o.topic.id]));

  const used = new Set<string>();
  const weeks: Week[] = input.weeks
    .map((w) => ({
      number: w.number,
      ...((w.title ?? old?.weeks.find((x) => x.number === w.number)?.title) && { title: w.title ?? old!.weeks.find((x) => x.number === w.number)!.title }),
      ...(w.starts_on && { starts_on: w.starts_on }),
      topics: w.topics.map((t) => {
        let id = t.id && oldTopics.has(t.id) ? t.id : byName.get(t.name.trim().toLowerCase());
        if (!id || used.has(id)) id = newId('tp');
        used.add(id);
        const { id: _ignored, archived: _a, ...rest } = t;
        const before = oldTopics.get(id)?.topic;
        const known = <T extends { source_id: string }>(refs?: T[]) => refs?.filter((r) => input.sources.some((s) => s.id === r.source_id));
        const locations = rest.locations ?? known(before?.locations);
        const exercises = rest.exercises ?? known(before?.exercises);
        const emphasis = rest.emphasis ?? before?.emphasis;
        return { id, ...rest, ...(locations && { locations }), ...(exercises && { exercises }), ...(emphasis && { emphasis }) };
      }),
    }))
    .sort((a, b) => a.number - b.number);

  const referenced = new Set(log.filter((l) => l.course_id === old?.id).map((l) => l.topic_id));
  for (const [id, { topic, week }] of oldTopics) {
    if (used.has(id) || !referenced.has(id)) continue;
    let target = weeks.find((w) => w.number === week);
    if (!target) {
      target = { number: week, topics: [] };
      weeks.push(target);
      weeks.sort((a, b) => a.number - b.number);
    }
    target.topics.push({ ...topic, archived: true });
  }

  const stamp = now.toISOString();
  return {
    id: old?.id ?? newId('cr'),
    name: input.name,
    ...(input.code && { code: input.code }),
    ...(input.term && { term: input.term }),
    created_at: old?.created_at ?? stamp,
    updated_at: stamp,
    sources: input.sources,
    ...((input.assessments ?? old?.assessments) && { assessments: input.assessments ?? old!.assessments }),
    weeks,
  };
}

export function activeTopics(course: Course): { topic: Topic; week: number }[] {
  return course.weeks.flatMap((w) => w.topics.filter((t) => !t.archived).map((topic) => ({ topic, week: w.number })));
}

export function findTopic(course: Course, idOrName: string): { topic: Topic; week: number } | null {
  const key = idOrName.trim().toLowerCase();
  const all = activeTopics(course);
  return (
    all.find((t) => t.topic.id === idOrName) ??
    all.find((t) => t.topic.name.toLowerCase() === key) ??
    all.find((t) => t.topic.name.toLowerCase().includes(key)) ??
    null
  );
}

/**
 * The week the student is in. With start dates: the last week that has started.
 * Without: the first week that still has an unasked topic, or the latest week the student
 * has already worked on, whichever is later (someone studying week 7 is at least in week 7).
 */
export function currentWeek(course: Course, today: string, askedTopicIds: Set<string>, touchedTopicIds: Set<string> = askedTopicIds): number {
  const dated = course.weeks.filter((w) => w.starts_on);
  if (dated.length > 0) {
    const started = dated.filter((w) => w.starts_on! <= today);
    return started.length > 0 ? started.at(-1)!.number : course.weeks[0]!.number;
  }
  const open = course.weeks.find((w) => w.topics.some((t) => !t.archived && !askedTopicIds.has(t.id)));
  const firstOpen = (open ?? course.weeks.at(-1)!).number;
  const worked = course.weeks.filter((w) => w.topics.some((t) => touchedTopicIds.has(t.id))).map((w) => w.number);
  return Math.max(firstOpen, ...worked);
}

/** A term is about 14 weeks. Used when the syllabus gives no dates. */
export const TERM_WEEKS = 14;

function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** The last day of the term: the last week's end, the last exam, or 14 weeks after the course was added. */
export function termEnd(course: Course): string {
  const candidates: string[] = [];
  const lastStart = course.weeks.map((w) => w.starts_on).filter((d): d is string => Boolean(d)).sort().at(-1);
  if (lastStart) candidates.push(addDays(lastStart, 6));
  for (const a of course.assessments ?? []) if (a.date) candidates.push(a.date);
  if (candidates.length > 0) return candidates.sort().at(-1)!;
  const start = course.weeks.find((w) => w.starts_on)?.starts_on ?? (course.created_at ?? new Date().toISOString()).slice(0, 10);
  return addDays(start, TERM_WEEKS * 7);
}

/**
 * The day a topic must be remembered on: the next exam that covers its week (a midterm, then the final).
 * With no such exam, the end of the term. Never earlier than today.
 */
export function examDay(course: Course, week: number, today: string): string {
  const next = (course.assessments ?? [])
    .filter((a) => a.date && a.date >= today && a.weeks.includes(week))
    .map((a) => a.date!)
    .sort()[0];
  const day = next ?? termEnd(course);
  return day >= today ? day : today;
}

/** The week the student is in, from the Log. One definition for selection and progress. */
export function weekNow(course: Course, log: { course_id: string; topic_id: string; kind: string }[], today: string): number {
  const mine = log.filter((l) => l.course_id === course.id);
  // Reading a summary page does not finish a week; only practice does.
  const practised = new Set(mine.filter((l) => l.kind !== 'page').map((l) => l.topic_id));
  return currentWeek(course, today, practised, new Set(mine.map((l) => l.topic_id)));
}

export interface DatesInput {
  /** The first day of the first week of classes. */
  term_start?: string;
  assessments?: { name: string; date: string; weeks?: number[] }[];
}

/** Fills in dates the student gave: week start dates from the term start, and exam dates. */
export function applyDates(course: Course, dates: DatesInput): Course {
  const first = Math.min(...course.weeks.map((w) => w.number));
  const weeks = course.weeks.map((w) =>
    dates.term_start ? { ...w, starts_on: addDays(dates.term_start, (w.number - first) * 7) } : w,
  );
  const assessments = [...(course.assessments ?? [])];
  for (const a of dates.assessments ?? []) {
    const i = assessments.findIndex((x) => x.name.toLowerCase() === a.name.toLowerCase());
    if (i >= 0) {
      assessments[i] = { ...assessments[i]!, date: a.date, ...(a.weeks?.length ? { weeks: a.weeks } : {}) };
    } else {
      // No weeks given: the exam covers every week that has started by then.
      const started = weeks.filter((w) => !w.starts_on || w.starts_on <= a.date).map((w) => w.number);
      assessments.push({ name: a.name, date: a.date, weeks: a.weeks?.length ? a.weeks : started });
    }
  }
  return { ...course, weeks, ...(assessments.length > 0 && { assessments }) };
}

/** An updated map without dates must not erase dates the student already gave. */
export function keepDates(course: Course, old: Course | null): Course {
  if (!old) return course;
  const weeks = course.weeks.map((w) => {
    const before = old.weeks.find((x) => x.number === w.number)?.starts_on;
    return !w.starts_on && before ? { ...w, starts_on: before } : w;
  });
  const fresh = course.assessments ?? [];
  const assessments = fresh.map((a) => {
    const before = (old.assessments ?? []).find((x) => x.name.toLowerCase() === a.name.toLowerCase())?.date;
    return !a.date && before ? { ...a, date: before } : a;
  });
  for (const a of old.assessments ?? []) {
    if (a.date && !fresh.some((x) => x.name.toLowerCase() === a.name.toLowerCase())) assessments.push(a);
  }
  return { ...course, weeks, ...(assessments.length > 0 && { assessments }) };
}

/** What the model should ask the student for, because the syllabus did not say. */
export function missingDates(course: Course): string[] {
  const missing: string[] = [];
  if (!course.weeks.some((w) => w.starts_on)) missing.push('the date classes started (the first day of week 1)');
  const exams = course.assessments ?? [];
  if (exams.length === 0) missing.push('the midterm and final exam dates');
  for (const a of exams) if (!a.date) missing.push(`the date of the ${a.name}`);
  return missing;
}

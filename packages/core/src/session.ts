// The session engine: opens sessions, hands out one step at a time, records every result in the Log.
// Contract: docs/tool-contract.md ("start_session", "next_step", "Model kaydı atlarsa").

import { activeTopics, examDay, findTopic, weekNow } from './course.js';
import { daysBetween } from './util.js';
import { isDue, shouldAskConfidence, topicView } from './progress.js';
import { examSoon, inDays, mockTopics, topicsToCheck, topicsToRepair, weakTopics, MAX_REPAIR, MOCK_LENGTH, type ExamPhase } from './exam.js';
import { selectStudyTopics, studyLength, topicViews } from './select.js';
import { studyPageInstruction } from './study-page.js';
import {
  adaptDifficulty,
  buildAskQuestion,
  buildSimpleStep,
  buildSummary,
  pickQuestion,
  questionRules,
  type SessionSummaryData,
  type Step,
} from './steps.js';
import type { Store } from './store.js';
import type { Confidence, Course, LogEntry, Mode, Profile, Result, SolveOutcome } from './types.js';
import { DEFAULT_PROFILE, SCHEMA_VERSION } from './types.js';
import { localDay, newId } from './util.js';

export const STEP_EXPIRY_HOURS = 6;
const MAX_CHALLENGE_LENGTH = 20;
const MAX_LEARN_TOPICS = 3;
/** Topics per part of the study page. More would make the student wait and then read too long before practising. */
const PAGE_PART = 3;
/** A named scope gets one question per topic up to this many, even if that is more than the default length. */
const MAX_SCOPED_LENGTH = 15;

export interface Session {
  id: string;
  status: 'open' | 'closed';
  course_id: string;
  mode: Mode;
  plan: string;
  created_at: string;
  queue: string[];
  position: number;
  open_step: Step | null;
  /** The last step handed out. After closing, this is the summary. */
  last_step: Step | null;
  reported: string[];
  results: SessionSummaryData['results'];
  problem?: { ref: string; topic_id: string };
  solve_phase?: 'path' | 'work' | 'similar';
  solve_path?: 'answer' | 'guide';
  /** The student agreed to the plan. Study and challenge sessions start with a plan step. */
  confirmed?: boolean;
  /** New topics that have had no study page yet. Each part of the page comes right before the questions on it. */
  page_topics?: string[];
  /** The topics the open page step covers, and those already covered in this session. */
  page_now?: string[];
  paged?: string[];
  /** No (more) pages in this session: the student does not want them. */
  page_done?: boolean;
  /** Exam prep: the exam, all topics it covers, and where the session is. Questions of later phases depend on the answers. */
  exam?: { name: string; days: number; topic_ids: string[]; phase: ExamPhase; phase_start: number; repaired: string[] };
}

export interface Context {
  store: Store;
  now: () => Date;
  /** True when the client can show the server's own pages (MCP Apps). */
  pages?: () => boolean;
  /** Used until the student sets one. The local package passes the computer's own time zone. */
  timezone?: string;
}

/** What a tool hands back: data for structuredContent, plus the instruction the model must follow. */
export interface Reply {
  data: Record<string, unknown>;
  instruction: string;
}

export interface StartInput {
  mode: Mode;
  course_id?: string;
  scope?: { weeks?: number[]; topic_ids?: string[] };
  length?: number;
  problem?: { ref: string; topic?: string };
}

export interface ReportInput {
  session_id: string;
  step_id: string;
  result?: Result;
  hints_used?: number;
  answer_shown?: boolean;
  confidence?: Confidence;
  why_wrong?: string;
  question_summary?: string;
  choice?: 'answer' | 'guide';
  outcome?: SolveOutcome;
  done?: boolean;
  ready?: boolean;
  skip_page?: boolean;
  skip_check?: boolean;
  end_session?: boolean;
}

export async function getProfile(ctx: Context): Promise<Profile> {
  return (await ctx.store.getProfile()) ?? { ...DEFAULT_PROFILE, timezone: ctx.timezone ?? 'UTC' };
}

/** Picks the course: the one asked for, or the only one. Returns an instruction when that is not possible. */
export async function resolveCourse(ctx: Context, courseId?: string): Promise<Course | Reply> {
  const { courses } = await ctx.store.getMap();
  if (courses.length === 0) {
    return {
      data: { error: 'no_course' },
      instruction:
        'The student has no course yet. Ask them to share their syllabus (and textbook if they have it) in this project, then read the files and call setup_course.',
    };
  }
  if (courseId) {
    const key = courseId.trim().toLowerCase();
    const c =
      courses.find((x) => x.id === courseId) ??
      courses.find((x) => x.name.toLowerCase() === key || x.code?.toLowerCase() === key);
    if (c) return c;
  } else if (courses.length === 1) return courses[0]!;
  const unknown = courseId ? `There is no course "${courseId}" here. Tell the student, and offer to add it if it is new. ` : '';
  return {
    data: { error: 'which_course', courses: courses.map((c) => ({ id: c.id, name: c.name })) },
    instruction: `${unknown}If the student already said which course, call the tool again with its course_id without asking. Otherwise ask which one they mean first. Courses: ${courses.map((c) => `${c.name} (${c.id})`).join(', ')}.`,
  };
}

/** Steps left unreported for 6 hours are logged as expired and their session is closed. */
export async function expireStale(ctx: Context): Promise<void> {
  const s = await ctx.store.getOpenSession();
  if (!s?.open_step) return;
  const age = ctx.now().getTime() - Date.parse(s.open_step.opened_at);
  if (age < STEP_EXPIRY_HOURS * 3_600_000) return;
  if (s.open_step.kind === 'ask_question' && s.open_step.topic && s.open_step.question) {
    const profile = await getProfile(ctx);
    await ctx.store.appendLog(questionLine(s, s.open_step, { result: 'expired' }, profile, ctx.now()));
  }
  s.status = 'closed';
  s.open_step = null;
  await ctx.store.saveSession(s);
}

/** A line put in front of other tools' replies while a step is still open. */
export async function openStepReminder(ctx: Context): Promise<string | null> {
  const s = await ctx.store.getOpenSession();
  if (!s?.open_step) return null;
  return `Reminder: step ${s.open_step.step_id} in session ${s.id} is still open. Report it with next_step before you start anything new.`;
}

export async function startSession(ctx: Context, input: StartInput): Promise<Reply> {
  await expireStale(ctx);
  const open = await ctx.store.getOpenSession();
  if (open?.open_step?.kind === 'confirm_plan') {
    // Only a plan was shown, nothing happened yet: drop it and start what was asked for now.
    open.status = 'closed';
    open.open_step = null;
    await ctx.store.saveSession(open);
  } else if (open?.open_step) {
    return stepReply(
      open,
      open.open_step,
      'There is an unfinished step from earlier. Finish or report it first. If the student wants to do something else, call next_step for this step with end_session true, then call start_session again. ',
    );
  }

  const course = await resolveCourse(ctx, input.course_id);
  if (!isCourse(course)) return course;
  const now = ctx.now();
  const profile = await getProfile(ctx);
  const today = localDay(now, profile.timezone);
  const log = await ctx.store.getLog();
  const views = topicViews(course, log, now, today);

  const session: Session = {
    id: newId('se'),
    status: 'open',
    course_id: course.id,
    mode: input.mode,
    plan: '',
    created_at: now.toISOString(),
    queue: [],
    position: 0,
    open_step: null,
    last_step: null,
    reported: [],
    results: [],
  };

  if (input.mode === 'study') {
    // "study week 7": only the weeks or topics the student named.
    const weeks = new Set(input.scope?.weeks ?? []);
    const ids = new Set(input.scope?.topic_ids ?? []);
    // An exam in the next few days: the session is about what it covers, not about this week.
    const exam = ids.size === 0 ? examSoon(course, today) : null;
    if (exam && weeks.size === 0) for (const w of exam.weeks) weeks.add(w);
    const scoped = weeks.size > 0 || ids.size > 0;
    const pool: Course = scoped
      ? {
          ...course,
          weeks: course.weeks
            .map((w) => ({ ...w, topics: w.topics.filter((t) => weeks.has(w.number) || ids.has(t.id)) }))
            .filter((w) => w.topics.some((t) => !t.archived)),
        }
      : course;
    if (scoped && pool.weeks.length === 0) {
      return { data: { error: 'empty_scope' }, instruction: 'No topics match that scope. Show the student the weeks of the course and ask again.' };
    }
    if (exam && !input.length && [...weeks].every((w) => exam.weeks.includes(w))) {
      const topicIds = activeTopics(pool).map((t) => t.topic.id);
      session.queue = topicsToCheck(course, log, topicIds, today);
      session.exam = { name: exam.name, days: exam.days, topic_ids: topicIds, phase: 'check', phase_start: 0, repaired: [] };
      session.plan = examPlan(course, log, session);
      const step = await nextStep(ctx, session, course, profile);
      await ctx.store.saveSession(session);
      return stepReply(session, step, '', { plan: session.plan });
    }
    const week = scoped ? Math.max(...pool.weeks.map((w) => w.number)) : weekNow(course, log, today);
    const inScope = activeTopics(pool).map((t) => t.topic.id);
    const length =
      scoped && !input.length
        ? Math.max(studyLength(profile), Math.min(inScope.length, MAX_SCOPED_LENGTH))
        : studyLength(profile, input.length);
    session.queue = selectStudyTopics(pool, views, today, length, week, scoped);
    if (session.queue.length === 0) {
      return { data: { error: 'no_topics' }, instruction: 'This course has no topics yet. Offer to fix the course map with setup_course.' };
    }
    // Without a scope, new topics come one week at a time: this week's first, then the earliest week
    // never practised (catching up). What the student asked for by name is never dropped.
    const paged = new Set(log.filter((l) => l.course_id === course.id && l.kind === 'page').map((l) => l.topic_id));
    const isNew = (id: string) => views.get(id)!.state === 'new';
    const weekOf = (id: string) => findTopic(course, id)!.week;
    const picked = [...new Set(session.queue)];
    const newWeek = picked.filter(isNew).map(weekOf)[0];
    const unique = picked.filter((id) => scoped || !isNew(id) || weekOf(id) === newWeek);
    const pageTopics = unique.filter((id) => isNew(id) && !paged.has(id));
    // Topics that get a study page are practised first, right after the page.
    const ordered = [...pageTopics, ...unique.filter((id) => !pageTopics.includes(id))];
    // Each topic at most twice. A single topic gets three questions, from easy to hard, like learn.
    const again = ordered.length > 1 ? ordered.slice(0, Math.max(0, length - ordered.length)) : [ordered[0]!, ordered[0]!].slice(0, Math.max(0, length - 1));
    session.queue = [...ordered, ...again];
    session.page_topics = pageTopics;

    const dueCount = unique.filter((id) => isDue(views.get(id)!, today)).length;
    const sentences: string[] = [];
    if (pageTopics.length > 0) {
      sentences.push(
        `${weekLabel(course, pageTopics)} ${new Set(pageTopics.map(weekOf)).size > 1 ? 'are' : 'is'} new for the student (${topicNames(course, pageTopics)}). ${pagePlan(pageTopics.length)} ${session.queue.length} questions in total.`,
      );
    } else {
      sentences.push(`${session.queue.length} practice questions on ${unique.length} topic${unique.length > 1 ? 's' : ''}: ${topicNames(course, unique)}.`);
    }
    if (dueCount > 0) sentences.push(dueCount === 1 ? 'One topic is due for review today.' : `${dueCount} topics are due for review today.`);
    const leftOut = scoped ? inScope.filter((id) => !session.queue.includes(id)) : [];
    if (leftOut.length > 0) sentences.push(`Not in this session: ${topicNames(course, leftOut)}. Say so, and that the next session covers them.`);
    const memory = lastMistakes(course, log, new Set(session.queue));
    if (memory) sentences.push(memory);
    session.plan = sentences.join(' ');
  } else if (input.mode === 'learn') {
    // "Teach me X": a study page on the topic, then practice from easy to hard.
    const weeks = new Set(input.scope?.weeks ?? []);
    const ids = new Set(input.scope?.topic_ids ?? []);
    const chosen = activeTopics(course).filter((t) => weeks.has(t.week) || ids.has(t.topic.id));
    if (chosen.length === 0) {
      const list = activeTopics(course).map((t) => `${t.topic.name} (${t.topic.id}, week ${t.week})`).join(', ');
      return {
        data: { error: 'scope_required' },
        instruction: `Find the topic the student wants to learn and call start_session again with scope.topic_ids (or scope.weeks for a whole week). If it is not clear, ask in one short question. Topics: ${list}.`,
      };
    }
    const topicIds = chosen.slice(0, MAX_LEARN_TOPICS).map((t) => t.topic.id);
    const rounds = topicIds.length === 1 ? 3 : 2;
    session.queue = Array.from({ length: rounds }, () => topicIds).flat();
    session.page_topics = topicIds;
    const label = topicIds.length === 1 ? `"${findTopic(course, topicIds[0]!)!.topic.name}"` : weekLabel(course, topicIds);
    session.plan = `You teach ${label}${chosen.length > MAX_LEARN_TOPICS ? ` (the first ${MAX_LEARN_TOPICS} topics: ${topicNames(course, topicIds)})` : ''}. First a study page made from the student's own material, with worked examples and short questions to try. Then ${session.queue.length} practice questions, from easy to hard.`;
    const memory = lastMistakes(course, log, new Set(session.queue));
    if (memory) session.plan += ` ${memory}`;
  } else if (input.mode === 'challenge') {
    const weeks = new Set(input.scope?.weeks ?? []);
    const ids = new Set(input.scope?.topic_ids ?? []);
    if (weeks.size === 0 && ids.size === 0) {
      return {
        data: { error: 'scope_required' },
        instruction: 'A challenge needs a scope. Ask the student which weeks or topics (for example "weeks 3 to 5" or "the midterm"), then call start_session again with scope.',
      };
    }
    const inScope = activeTopics(course).filter((t) => weeks.has(t.week) || ids.has(t.topic.id));
    if (inScope.length === 0) {
      return { data: { error: 'empty_scope' }, instruction: 'No topics match that scope. Show the student the weeks of the course and ask again.' };
    }
    session.queue = inScope.map((t) => t.topic.id).slice(0, input.length ?? MAX_CHALLENGE_LENGTH);
    const from = weeks.size > 0 ? `weeks ${[...weeks].sort((a, b) => a - b).join(', ')}` : 'the chosen topics';
    session.plan = `${session.queue.length} questions from ${from}, no hints: ${topicNames(course, session.queue)}.`;
  } else {
    if (!input.problem?.ref) {
      return {
        data: { error: 'problem_required' },
        instruction: 'Call start_session again with problem.ref (where the question is, e.g. "Homework 3, Question 2") and problem.topic. Never send the question text.',
      };
    }
    const found = input.problem.topic ? findTopic(course, input.problem.topic) : null;
    if (!found) {
      const list = activeTopics(course).map((t) => `${t.topic.name} (${t.topic.id})`).join(', ');
      return {
        data: { error: 'topic_required' },
        instruction: `Decide which course topic this question belongs to, then call start_session again with problem.topic set to its id. Topics: ${list}.`,
      };
    }
    session.problem = { ref: input.problem.ref, topic_id: found.topic.id };
    session.queue = [found.topic.id];
    session.solve_phase = 'path';
    session.plan = `Help with ${input.problem.ref}, then one similar question.`;
  }

  const step = await nextStep(ctx, session, course, profile);
  await ctx.store.saveSession(session);
  return stepReply(session, step, '', { plan: session.plan });
}

export async function reportStep(ctx: Context, input: ReportInput): Promise<Reply> {
  await expireStale(ctx);
  const session = await ctx.store.getSession(input.session_id);
  if (!session) {
    return { data: { error: 'unknown_session' }, instruction: 'That session does not exist. Call start_session to begin a new one.' };
  }
  if (session.reported.includes(input.step_id)) {
    const current = session.open_step ?? session.last_step;
    if (!current) return { data: { error: 'session_closed' }, instruction: 'This session is over. Call start_session if the student wants to continue.' };
    return stepReply(session, current, 'This step was already saved. ');
  }
  if (!session.open_step || session.status !== 'open') {
    return { data: { error: 'session_closed' }, instruction: 'This session is over (it may have expired). Call start_session if the student wants to continue.' };
  }
  const step = session.open_step;
  if (input.step_id !== step.step_id) {
    return stepReply(session, step, `Step ${input.step_id} is not the open step. The open step is ${step.step_id}; do it or report it. `);
  }

  // The student stops: close whatever is open without asking the model for more fields.
  if (input.end_session) {
    if (step.kind === 'ask_question' && !input.result) input = { ...input, result: 'skipped' };
    if (step.kind === 'guide_problem' && !input.outcome) input = { ...input, outcome: 'stopped' };
  }
  const missing = input.end_session ? [] : missingFields(step, input);
  if (missing.length > 0) {
    return stepReply(session, step, `Call next_step again for this step with: ${missing.join(', ')}. `);
  }

  const now = ctx.now();
  const profile = await getProfile(ctx);
  const course = await resolveCourse(ctx, session.course_id);
  if (!isCourse(course)) return course;

  // The student did not want this plan: close the session and let the model start the one they asked for.
  if (step.kind === 'confirm_plan' && !input.ready) {
    session.reported.push(step.step_id);
    session.status = 'closed';
    session.open_step = null;
    session.last_step = null;
    await ctx.store.saveSession(session);
    return {
      data: { session_id: session.id, closed: true },
      instruction:
        'The student wants something else. Ask what they want in one short question if it is not clear yet, then call start_session with it (for example scope weeks or topic_ids, or a different length).',
    };
  }

  // Record what happened.
  if (step.kind === 'confirm_plan') {
    session.confirmed = true;
    if (input.skip_page) session.page_done = true;
    // Not studied yet: checking would only make them guess. Go straight to the study page.
    if (input.skip_check && session.exam) session.queue = [];
  } else if (step.kind === 'write_page' && input.done) {
    const covered = session.page_now ?? session.page_topics ?? [];
    for (const topicId of covered) {
      await ctx.store.appendLog({ ...baseLine(session, step, profile, now), topic_id: topicId, kind: 'page' });
    }
    session.paged = [...(session.paged ?? []), ...covered];
  } else if (step.kind === 'write_page') {
    // Stopped before the page was read: nothing is logged, so the page is offered again next time.
  } else if (step.kind === 'ask_question') {
    const line = questionLine(session, step, input, profile, now);
    await ctx.store.appendLog(line);
    session.results.push({
      topic_id: step.topic!.id,
      topic_name: step.topic!.name,
      result: line.result!,
      ...(line.why_wrong && { why_wrong: line.why_wrong }),
    });
    session.position += 1;
    if (session.mode === 'solve') session.queue = [];
  } else if (step.kind === 'choose_solve_path') {
    session.solve_path = input.choice!;
    session.solve_phase = 'work';
  } else if (step.kind === 'guide_problem' || step.kind === 'explain_solution') {
    const outcome: SolveOutcome = step.kind === 'guide_problem' ? input.outcome! : input.done || !input.end_session ? 'explained' : 'stopped';
    await ctx.store.appendLog(solveLine(session, step, outcome, input.hints_used, profile, now));
    session.results.push({ topic_id: session.problem!.topic_id, topic_name: step.topic?.name ?? '', result: outcome });
    session.solve_phase = 'similar';
    if (outcome === 'stopped') session.queue = [];
  }
  session.reported.push(step.step_id);

  if (input.end_session) {
    session.queue = [];
    if (session.exam) session.exam.phase = 'mock'; // no further phase
  }
  const next = await nextStep(ctx, session, course, profile);
  await ctx.store.saveSession(session);
  return stepReply(session, next, '');
}

function missingFields(step: Step, input: ReportInput): string[] {
  switch (step.kind) {
    case 'ask_question':
      return input.result ? [] : ['result (correct, partly, wrong or skipped)'];
    case 'confirm_plan':
      return input.ready !== undefined ? [] : ['ready (true to start, false if the student wants something else)'];
    case 'write_page':
      return input.done ? [] : ['done (true once the student has read the page and is ready to practise)'];
    case 'choose_solve_path':
      return input.choice ? [] : ['choice ("answer" or "guide")'];
    case 'guide_problem':
      return input.outcome ? [] : ['outcome (solved_alone, solved_with_hints, asked_show_me or stopped)'];
    default:
      return [];
  }
}

/** Decides and opens the next step. Closes the session with a summary when nothing is left. */
async function nextStep(ctx: Context, session: Session, course: Course, profile: Profile): Promise<Step> {
  const now = ctx.now();
  let step: Step | null = null;

  if (session.exam && (session.confirmed || session.queue.length === 0)) await advanceExam(ctx, session, course);
  const needsPage = (session.page_topics?.length ?? 0) > 0 && !session.page_done && session.queue.length > 0;
  const checks = session.exam?.phase === 'check';
  const pageNow = nextPagePart(session);
  if (session.mode !== 'solve' && !session.confirmed && session.queue.length > 0) {
    step = buildSimpleStep(
      'confirm_plan',
      session.id,
      (id) =>
        `You lead this session like a tutor. Before anything else, tell the student today's plan in your own words, in two or three short sentences, warm and concrete. The plan: ${session.plan} ` +
        'If the plan mentions an earlier mistake, say it so the student sees you remember. End with "Ready?". Do not ask a question yet and do not make the page yet. ' +
        `If they say yes, call next_step with session_id "${session.id}", step_id "${id}", ready true` +
        (needsPage ? ' (add skip_page true only if they say they do not need the study page)' : '') +
        (checks ? ' (add skip_check true if they say they have not studied these topics yet: then you start with the study page instead of the check)' : '') +
        '. If they want something else (other weeks, one topic, fewer questions), call next_step with ready false.',
      ['ready', ...(needsPage ? ['skip_page'] : []), ...(checks ? ['skip_check'] : [])],
      now,
    );
  } else if (pageNow.length > 0) {
    session.page_now = pageNow;
    const topics = pageNow.map((tid) => {
      const t = findTopic(course, tid)!.topic;
      const where = (t.locations ?? [])
        .map((l) => `${course.sources.find((x) => x.id === l.source_id)?.title ?? l.source_id}, ${l.ref}`)
        .join('; ');
      return `"${t.name}"${where ? ` (${where})` : ''}`;
    });
    const all = session.page_topics!;
    step = buildSimpleStep(
      'write_page',
      session.id,
      (id) =>
        studyPageInstruction({
          title: session.exam ? `${session.exam.name}: study page` : all.length === 1 ? findTopic(course, all[0]!)!.topic.name : weekLabel(course, all),
          topics,
          part: Math.floor((session.paged?.length ?? 0) / PAGE_PART) + 1,
          parts: Math.ceil(all.length / PAGE_PART),
          language: profile.language,
          sessionId: session.id,
          stepId: id,
        }),
      ['done'],
      now,
    );
  } else if (session.mode === 'solve' && session.problem) {
    const found = findTopic(course, session.problem.topic_id);
    const topicRef = found ? { id: found.topic.id, name: found.topic.name, week: found.week } : undefined;
    const ref = session.problem.ref;
    if (session.solve_phase === 'path') {
      step = buildSimpleStep(
        'choose_solve_path',
        session.id,
        (id) =>
          `The student brought ${ref}. Read it from their files (if you cannot open it, ask them to paste or photograph it, and never make it up). Ask exactly one thing: "Do you want the answer, or should I guide you?" Then call next_step with session_id "${session.id}", step_id "${id}" and choice ("answer" or "guide").`,
        ['choice'],
        now,
        topicRef,
      );
    } else if (session.solve_phase === 'work' && session.solve_path === 'guide') {
      step = buildSimpleStep(
        'guide_problem',
        session.id,
        (id) =>
          `Guide the student through ${ref} without giving the solution. Ask one guiding question at a time and let them do the work. If they say "Show me" or ask for the answer, switch to the full solution, step by step. When they finish or leave, call next_step with session_id "${session.id}", step_id "${id}", outcome (solved_alone if they needed no hints, solved_with_hints, asked_show_me, or stopped) and hints_used.`,
        ['outcome', 'hints_used'],
        now,
        topicRef,
      );
    } else if (session.solve_phase === 'work') {
      step = buildSimpleStep(
        'explain_solution',
        session.id,
        (id) =>
          `Explain the full solution to ${ref} step by step, using ${profile.style.replace('_', ' ')}. Check the student can follow. Then call next_step with session_id "${session.id}", step_id "${id}" and done true.`,
        ['done'],
        now,
        topicRef,
      );
    } else if (session.queue.length > 0 && found) {
      step = await askStep(ctx, session, course, profile, found.topic.id, 'Practice question', 'Now offer one similar question on the same topic. If the student says "not now", report result "skipped" without asking it. ');
      session.queue = [];
    }
  } else if (session.position < session.queue.length) {
    const topicId = session.queue[session.position]!;
    step = await askStep(ctx, session, course, profile, topicId, questionHint(session));
  }

  if (!step) {
    const tip = await suggestNext(ctx, course, profile);
    step = buildSummary(summarize(session), now, tip && `${tip.why} Suggest they say "${tip.say}".`, ctx.pages?.() ?? false);
    session.status = 'closed';
    session.open_step = null;
  } else {
    session.open_step = step;
  }
  session.last_step = step;
  return step;
}

async function askStep(
  ctx: Context,
  session: Session,
  course: Course,
  profile: Profile,
  topicId: string,
  progressHint: string,
  pretext?: string,
): Promise<Step | null> {
  const found = findTopic(course, topicId);
  if (!found) return null;
  const now = ctx.now();
  const log = await ctx.store.getLog();
  const lines = log.filter((l) => l.course_id === course.id && l.topic_id === topicId);
  const view = topicView(lines, now, examDay(course, found.week, localDay(now, profile.timezone)));
  const { rules, difficulty: base } = questionRules(view.state, profile, session.mode, shouldAskConfidence(lines));
  const lastInSession = log.filter((l) => l.session_id === session.id && l.kind === 'question').at(-1);
  let difficulty = adaptDifficulty(base, lines, lastInSession);
  if (session.mode === 'learn') {
    // Easy to hard: start at 1 and go up one level after each right answer on this topic in this session.
    const here = lines.filter((l) => l.session_id === session.id && l.kind === 'question');
    const right = here.filter((l) => l.result === 'correct').length;
    const lastWrong = here.at(-1)?.result === 'wrong';
    difficulty = Math.min(3, 1 + right) - (lastWrong && right > 0 ? 1 : 0);
  }
  const examPhase = session.exam?.phase === 'check' || session.exam?.phase === 'mock' ? session.exam.phase : undefined;
  if (examPhase) {
    difficulty = examPhase === 'mock' ? 3 : 2;
    rules.hints_allowed = 0;
    if (examPhase === 'check') rules.explain.length = 'one_sentence';
  }
  // A whole textbook exercise is too long for a quick check, and a mock question has to look like the exam.
  const { question, earlierSummaries } = pickQuestion(course, found.topic, lines, difficulty, Boolean(examPhase));
  // Make the memory visible: remind the model of the student's last mistake on this topic.
  const lastGraded = lines
    .filter((l) => l.kind === 'question' && (l.result === 'wrong' || l.result === 'partly' || l.result === 'correct'))
    .sort((a, b) => a.at.localeCompare(b.at))
    .at(-1);
  if (lastGraded?.why_wrong && lastGraded.result !== 'correct') {
    pretext =
      (pretext ?? '') +
      `Last time on this topic the student's mistake was: "${lastGraded.why_wrong}" Do not mention it before they answer. After you grade, tell them in one sentence whether they fixed that mistake this time. `;
  }
  return buildAskQuestion({
    sessionId: session.id,
    topic: found.topic,
    week: found.week,
    question,
    rules,
    earlierSummaries,
    progressHint,
    profile,
    ...(pretext && { pretext }),
    ...(examPhase && { examPhase }),
    now,
  });
}

/** The next topics to put on the study page: when the next question is on a new topic that is not on it yet. */
function nextPagePart(session: Session): string[] {
  const next = session.queue[session.position];
  if (session.mode === 'solve' || session.page_done || !next) return [];
  const left = (session.page_topics ?? []).filter((id) => !session.paged?.includes(id));
  return left.includes(next) ? left.slice(0, PAGE_PART) : [];
}

function pagePlan(topics: number): string {
  const what = 'with the idea, how to think, worked examples and short questions to try';
  return topics <= PAGE_PART
    ? `First you make a study page ${what}. Then you practise together.`
    : `You go in ${Math.ceil(topics / PAGE_PART)} parts: each time a few topics on a study page ${what}, then practice on them.`;
}

function questionHint(session: Session): string {
  const from = session.exam?.phase_start ?? 0;
  const label = session.exam ? { check: 'Quick check, question', repair: 'Weak topics, question', mock: 'Mock quiz, question' }[session.exam.phase] : 'Question';
  return `${label} ${session.position - from + 1} of ${session.queue.length - from}`;
}

/** Exam prep decides the next questions from the answers so far: check, then the weak topics, then the mock quiz. */
async function advanceExam(ctx: Context, session: Session, course: Course): Promise<void> {
  const exam = session.exam!;
  while (session.position >= session.queue.length && exam.phase !== 'mock') {
    exam.phase_start = session.position;
    // skip_check empties the queue before anything was asked, so the position is still right.
    if (exam.phase === 'check') {
      const log = await ctx.store.getLog();
      exam.phase = 'repair';
      exam.repaired = topicsToRepair(course, log, exam.topic_ids);
      const paged = new Set(log.filter((l) => l.course_id === course.id && l.kind === 'page').map((l) => l.topic_id));
      session.page_topics = exam.repaired.filter((id) => !paged.has(id));
      // Topics on the same part of the page stay together.
      session.queue.push(...session.page_topics, ...exam.repaired.filter((id) => paged.has(id)));
    } else {
      exam.phase = 'mock';
      session.queue.push(...mockTopics(exam.topic_ids, exam.repaired));
    }
  }
}

function examPlan(course: Course, log: LogEntry[], session: Session): string {
  const { name, days, topic_ids: ids } = session.exam!;
  const checks = session.queue.length;
  const mock = Math.min(MOCK_LENGTH, ids.length);
  const parts = [`${name} is ${inDays(days)}. It is about ${weekLabel(course, ids)}: ${ids.length} topic${ids.length === 1 ? '' : 's'}.`];
  const mockText = `a short mock quiz: ${mock} exam-style question${mock === 1 ? '' : 's'}, no hints`;
  if (checks > 0) {
    parts.push(
      `First a quick check to find the gaps: ${checks} short question${checks === 1 ? '' : 's'}, one per topic. Then a study page and practice, only on the topics that need it. At the end ${mockText}. If the student has not studied these topics yet, you skip the check and start with the study page.`,
    );
  } else {
    const weak = weakTopics(course, log, ids);
    parts.push(
      weak.length > 0
        ? `From the last days you know what needs work: ${topicNames(course, weak)}. First practice on ${weak.length === 1 ? 'it' : 'them'}, then ${mockText}.`
        : `The student's last answer on every one of these topics was right. Today only ${mockText}.`,
    );
  }
  if (ids.length > MAX_REPAIR) parts.push(`That is a lot for one day: at most ${MAX_REPAIR} topics are practised today, the rest next time.`);
  parts.push('They can stop at any time and go on later: every answer is saved.');
  return parts.join(' ');
}

function summarize(session: Session): SessionSummaryData {
  const count = (r: string) => session.results.filter((x) => x.result === r).length;
  return {
    mode: session.mode,
    correct: count('correct') + count('solved_alone'),
    partly: count('partly') + count('solved_with_hints'),
    wrong: count('wrong') + count('asked_show_me') + count('explained'),
    skipped: count('skipped') + count('stopped'),
    results: session.results,
  };
}

function baseLine(session: Session, step: Step, profile: Profile, now: Date) {
  return {
    schema_version: SCHEMA_VERSION,
    id: newId('lg'),
    at: now.toISOString(),
    local_day: localDay(now, profile.timezone),
    course_id: session.course_id,
    topic_id: step.topic?.id ?? session.problem?.topic_id ?? session.queue[0]!,
    session_id: session.id,
    step_id: step.step_id,
    mode: session.mode,
  };
}

function questionLine(
  session: Session,
  step: Step,
  input: Pick<ReportInput, 'result' | 'hints_used' | 'answer_shown' | 'confidence' | 'why_wrong' | 'question_summary'>,
  profile: Profile,
  now: Date,
): LogEntry {
  const q = step.question!;
  const result = input.result!;
  const answered = result === 'correct' || result === 'partly' || result === 'wrong';
  return {
    ...baseLine(session, step, profile, now),
    kind: 'question',
    question: {
      origin: q.origin,
      source_id: q.source.id,
      ...(q.origin === 'book' && { ref: q.source.ref }),
      ...(q.origin === 'generated' && input.question_summary && { summary: input.question_summary.slice(0, 160) }),
      difficulty: q.difficulty,
    },
    result,
    hints_used: input.hints_used ?? 0,
    answer_shown: input.answer_shown ?? false,
    ...(answered && input.confidence && { confidence: input.confidence }),
    ...(answered && result !== 'correct' && input.why_wrong && { why_wrong: input.why_wrong.slice(0, 200) }),
  };
}

function solveLine(
  session: Session,
  step: Step,
  outcome: SolveOutcome,
  hintsUsed: number | undefined,
  profile: Profile,
  now: Date,
): LogEntry {
  return {
    ...baseLine(session, step, profile, now),
    kind: 'solve',
    solve: {
      problem_ref: session.problem!.ref,
      path: session.solve_path!,
      outcome,
      ...(hintsUsed !== undefined && { hints_used: hintsUsed }),
    },
  };
}

function stepReply(session: Session, step: Step, pretext: string, extra: Record<string, unknown> = {}): Reply {
  const { opened_at: _opened, ...visible } = step;
  return {
    data: { session_id: session.id, ...extra, step: visible },
    instruction: pretext + step.instruction,
  };
}

export function isCourse(x: Course | Reply): x is Course {
  return 'weeks' in x;
}

function topicNames(course: Course, ids: string[]): string {
  const names = [...new Set(ids)].map((id) => findTopic(course, id)?.topic.name).filter(Boolean) as string[];
  return names.length <= 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
}

/** "Week 6 (Multiple regression)" for the weeks these topics are in. */
function weekLabel(course: Course, topicIds: string[]): string {
  const weeks = [...new Set(topicIds.map((id) => findTopic(course, id)?.week).filter((w) => w !== undefined))].sort((a, b) => a - b);
  if (weeks.length === 1) {
    const title = course.weeks.find((w) => w.number === weeks[0])?.title;
    return `Week ${weeks[0]}${title ? ` (${title})` : ''}`;
  }
  return `Weeks ${weeks.join(', ')}`;
}

/** One sentence about what went wrong in the student's last session, so the plan can show the memory. */
function lastMistakes(course: Course, log: LogEntry[], today: Set<string>): string | null {
  const questions = log.filter((l) => l.course_id === course.id && l.kind === 'question');
  const lastSession = questions.at(-1)?.session_id;
  if (!lastSession) return null;
  const missed = [...new Set(questions.filter((l) => l.session_id === lastSession && (l.result === 'wrong' || l.result === 'partly')).map((l) => l.topic_id))];
  if (missed.length === 0) return null;
  const names = (ids: string[]) => {
    const n = ids.map((id) => findTopic(course, id)?.topic.name).filter(Boolean) as string[];
    return n.slice(0, 3).join(', ') + (n.length > 3 ? ` and ${n.length - 3} more` : '');
  };
  // Only promise what this session really does.
  const now = missed.filter((id) => today.has(id));
  const later = missed.filter((id) => !today.has(id));
  const parts: string[] = [];
  if (now.length > 0) parts.push(`Last time the student had trouble with: ${names(now)}. ${now.length === 1 ? 'It comes' : 'They come'} back today.`);
  if (later.length > 0) parts.push(`${now.length > 0 ? 'Also' : 'Last time the student had trouble with'}: ${names(later)}, which will come back when ${later.length === 1 ? 'it is' : 'they are'} due.`);
  return parts.join(' ');
}

/** One concrete next step, from the Log and the term calendar. `why` and `say` are written for the student. */
export interface Suggestion {
  why: string;
  say: string;
}

export async function suggestNext(ctx: Context, course: Course, profile: Profile): Promise<Suggestion | undefined> {
  const now = ctx.now();
  const today = localDay(now, profile.timezone);
  const log = await ctx.store.getLog();
  const views = topicViews(course, log, now, today);
  const week = weekNow(course, log, today);
  // 0. An exam in the next few days: only what it covers matters now.
  const soon = examSoon(course, today);
  if (soon) {
    const ids = activeTopics(course).filter((t) => soon.weeks.includes(t.week)).map((t) => t.topic.id);
    const weak = weakTopics(course, log, ids);
    return weak.length > 0
      ? { why: `${soon.name} is ${inDays(soon.days)}. Not solid yet for it: ${topicNames(course, weak)}.`, say: 'study' }
      : { why: `${soon.name} is ${inDays(soon.days)} and your last answer on every topic it covers was right. Practise once more under exam conditions.`, say: `challenge weeks ${soon.weeks.join(', ')}` };
  }
  // 1. An earlier week that was never practised: catch up there first.
  const behind = course.weeks.find(
    (w) => w.number < week && w.topics.some((t) => !t.archived && views.get(t.id)?.state === 'new'),
  );
  if (behind) {
    return {
      why: `Week ${behind.number}${behind.title ? ` (${behind.title})` : ''} is behind you and has topics you have never practised.`,
      say: `study week ${behind.number}`,
    };
  }
  // 2. An exam within two weeks: a challenge on its weeks.
  const exam = (course.assessments ?? [])
    .filter((a) => a.date && a.date >= today && daysBetween(today, a.date) <= 14)
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];
  if (exam) {
    const days = daysBetween(today, exam.date!);
    return {
      why: `The ${exam.name} is in ${days} day${days === 1 ? '' : 's'}. Practise its weeks under exam conditions.`,
      say: `challenge weeks ${exam.weeks.join(', ')}`,
    };
  }
  // 3. This week still has new topics.
  const fresh = course.weeks.find((w) => w.number === week)?.topics.filter((t) => !t.archived && views.get(t.id)?.state === 'new') ?? [];
  if (fresh.length > 0) {
    return { why: `Week ${week} still has ${fresh.length} new topic${fresh.length === 1 ? '' : 's'}. Go on with ${fresh.length === 1 ? 'it' : 'them'} tomorrow.`, say: 'study' };
  }
  // 4. Otherwise: come back when reviews are due.
  const nextDue = [...views.values()].map((v) => v.due).filter((d): d is string => Boolean(d) && d! > today).sort()[0];
  if (nextDue) return { why: `This week is covered. Your next reviews are due on ${nextDue}.`, say: 'study' };
  return undefined;
}

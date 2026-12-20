// Builds the steps the server hands to the model. Every step says what to do, how, and how to report.
// Contract: docs/tool-contract.md.

import type { Course, LogEntry, Mode, Profile, Topic, TopicState } from './types.js';
import { clamp, newId } from './util.js';

export type StepKind =
  | 'confirm_plan'
  | 'write_page'
  | 'ask_question'
  | 'choose_solve_path'
  | 'guide_problem'
  | 'explain_solution'
  | 'session_summary';

export type ExplainLength = 'one_sentence' | 'short' | 'normal' | 'detailed';

export interface QuestionRules {
  hints_allowed: number;
  feedback: 'immediate';
  ask_confidence: boolean;
  explain: { length: ExplainLength; style: Profile['style'] };
}

export interface StepQuestion {
  origin: 'book' | 'generated';
  source: { id: string; kind: string; title: string; ref: string; page?: number; page_to?: number };
  answer_key?: { ref: string };
  difficulty: number;
}

export interface Step {
  step_id: string;
  kind: StepKind;
  progress_hint?: string;
  topic?: { id: string; name: string; week: number };
  question?: StepQuestion;
  rules?: QuestionRules;
  instruction: string;
  report_with: { tool: 'next_step' | null; fields: string[] };
  summary?: SessionSummaryData;
  /** When the step was handed out. Used for the 6-hour expiry. */
  opened_at: string;
}

export interface SessionSummaryData {
  mode: Mode;
  correct: number;
  partly: number;
  wrong: number;
  skipped: number;
  results: { topic_id: string; topic_name: string; result: string; why_wrong?: string }[];
}

const SHORTER: Record<ExplainLength, ExplainLength> = {
  detailed: 'normal',
  normal: 'short',
  short: 'short',
  one_sentence: 'one_sentence',
};

/** Hints, difficulty and explanation length follow the topic's state (data-schema.md, section 6). */
export function questionRules(
  state: TopicState,
  profile: Profile,
  mode: Mode,
  askConfidence: boolean,
): { rules: QuestionRules; difficulty: number } {
  let difficulty: number;
  let hints: number;
  let length: ExplainLength;
  switch (state) {
    case 'new':
      [difficulty, hints, length] = [1, 2, profile.length];
      break;
    case 'learning':
      [difficulty, hints, length] = [2, 2, profile.length];
      break;
    case 'shaky':
      [difficulty, hints, length] = [2, 1, SHORTER[profile.length]];
      break;
    case 'solid':
      [difficulty, hints, length] = [3, 0, 'one_sentence'];
      break;
  }
  if (profile.push === 'gentle') difficulty -= 1;
  if (profile.push === 'hard') difficulty += 1;
  const challenge = mode === 'challenge';
  return {
    difficulty: clamp(difficulty, 1, 3),
    rules: {
      hints_allowed: challenge ? 0 : hints,
      feedback: 'immediate',
      ask_confidence: askConfidence,
      explain: { length, style: profile.style },
    },
  };
}

/**
 * Adaptive difficulty, like an adaptive exam. Learning works best when most answers (about 80-85%) are right.
 * - On a topic asked before: one level harder after a clean right answer, the same after partly or
 *   right with hints, one level easier after a wrong answer.
 * - A wrong answer just before, on any topic, makes the next question one level easier too.
 * `base` (from the topic's state and the student's push setting) is used for a topic not asked before.
 */
export function adaptDifficulty(base: number, topicLines: LogEntry[], lastInSession?: LogEntry): number {
  const graded = (l: LogEntry) =>
    l.kind === 'question' && !l.question?.pretest && (l.result === 'correct' || l.result === 'partly' || l.result === 'wrong');
  const lastOnTopic = topicLines.filter(graded).sort((a, b) => a.at.localeCompare(b.at)).at(-1);
  let d = base;
  if (lastOnTopic?.question) {
    const prev = lastOnTopic.question.difficulty;
    const clean = lastOnTopic.result === 'correct' && !lastOnTopic.hints_used && !lastOnTopic.answer_shown;
    if (lastOnTopic.result === 'wrong' || lastOnTopic.answer_shown) d = prev - 1;
    else if (clean) d = prev + 1;
    else d = prev;
  }
  d = clamp(d, 1, 3);
  if (lastInSession && lastInSession !== lastOnTopic && lastInSession.result === 'wrong') d -= 1;
  return clamp(d, 1, 3);
}

/**
 * Picks the question: the book's own exercise first, one not asked before, closest to the target difficulty.
 * If the book has none left, the model writes a new one from the topic's pages.
 */
export function pickQuestion(
  course: Course,
  topic: Topic,
  topicLines: LogEntry[],
  difficulty: number,
  /** Skip the book's exercises and let the model write one. */
  generatedOnly = false,
): { question: StepQuestion; earlierSummaries: string[] } {
  const askedRefs = new Set(topicLines.map((l) => l.question?.ref).filter(Boolean));
  const earlierSummaries = topicLines
    .map((l) => l.question?.summary)
    .filter((s): s is string => Boolean(s))
    .slice(-5);
  const unused = (topic.exercises ?? [])
    .filter((e) => !askedRefs.has(e.ref))
    .sort((a, b) => Math.abs((a.difficulty ?? 2) - difficulty) - Math.abs((b.difficulty ?? 2) - difficulty));
  const exercise = generatedOnly ? undefined : unused[0];
  if (exercise) {
    const src = course.sources.find((s) => s.id === exercise.source_id);
    return {
      earlierSummaries,
      question: {
        origin: 'book',
        source: {
          id: exercise.source_id,
          kind: src?.kind ?? 'textbook',
          title: src?.title ?? 'textbook',
          ref: exercise.ref,
          ...(exercise.page !== undefined && { page: exercise.page }),
        },
        ...(exercise.answer_ref && { answer_key: { ref: exercise.answer_ref } }),
        difficulty: exercise.difficulty ?? difficulty,
      },
    };
  }
  const loc = topic.locations?.[0];
  const src = loc ? course.sources.find((s) => s.id === loc.source_id) : course.sources.find((s) => s.kind === 'textbook');
  return {
    earlierSummaries,
    question: {
      origin: 'generated',
      source: {
        id: src?.id ?? loc?.source_id ?? 'src_unknown',
        kind: src?.kind ?? 'textbook',
        title: src?.title ?? 'the course material',
        ref: loc?.ref ?? topic.name,
        ...(loc?.page_from !== undefined && { page: loc.page_from }),
        ...(loc?.page_to !== undefined && { page_to: loc.page_to }),
      },
      difficulty,
    },
  };
}

const LENGTH_TEXT: Record<ExplainLength, string> = {
  one_sentence: 'one sentence',
  short: 'two or three sentences',
  normal: 'a short paragraph',
  detailed: 'a few paragraphs, step by step',
};

const STYLE_TEXT: Record<Profile['style'], string> = {
  formulas: 'formulas',
  plain_words: 'plain words, no formulas unless needed',
  examples: 'an example',
  visuals: 'a small diagram or table',
};

function pagesText(src: StepQuestion['source']): string {
  if (src.page !== undefined && src.page_to !== undefined) return `, pages ${src.page} to ${src.page_to}`;
  if (src.page !== undefined) return `, page ${src.page}`;
  return '';
}

export function buildAskQuestion(args: {
  sessionId: string;
  topic: Topic;
  week: number;
  question: StepQuestion;
  rules: QuestionRules;
  earlierSummaries: string[];
  progressHint: string;
  profile: Profile;
  pretext?: string;
  examPhase?: 'check' | 'mock';
  now: Date;
}): Step {
  const { question: q, rules } = args;
  const stepId = newId('st');
  const sourceLine = `Source: ${q.source.title}, ${q.source.ref}${pagesText(q.source)}`;
  const parts: string[] = [];
  if (args.pretext) parts.push(args.pretext);
  if (args.examPhase === 'check') {
    parts.push('This is a quick check to find gaps before the exam. Ask one thing the student can answer in a minute or two, on the main idea of the topic. Tell them "I do not know" is a useful answer here.');
  } else if (args.examPhase === 'mock') {
    parts.push(
      'This is a mock quiz question. Write it the way this course asks: follow an earlier quiz or exam if the student\'s files happen to have one, otherwise the homework and the worked examples in the notes, otherwise the textbook exercises. If there is none of these, use one concrete case with three short parts: work it out, justify it, say what it means. Never ask the student for an old exam. Do not say or hint which topic it is before you grade: finding the method is part of the question. On the first mock question, say in a few words what the style is based on, and that it is practice, not a prediction of the exam.',
    );
  }

  if (q.origin === 'book') {
    parts.push(
      `Open the student's ${q.source.title} and ask ${q.source.ref}${pagesText(q.source)} word for word. If it refers to a figure, table or earlier exercise, show or describe that too, so the student can answer without opening the book. If you cannot open that page, say so and ask the student to paste or photograph the question. Never write it from memory or make one up in its place. Show this line under the question: "${sourceLine}".`,
    );
  } else {
    parts.push(
      `Write one new question on "${args.topic.name}" (difficulty ${q.difficulty} of 3) based on ${q.source.title}, ${q.source.ref}${pagesText(q.source)}. If you cannot open it, say so before asking. Do not copy text from the material. ${args.examPhase === 'mock' ? 'After you grade, show this line' : 'Show this line under the question'}: "${sourceLine}".`,
    );
    if (args.earlierSummaries.length > 0) {
      parts.push(`Do not repeat these earlier questions: ${args.earlierSummaries.map((s) => `"${s}"`).join('; ')}.`);
    }
  }

  parts.push('Wait for the student to answer.');
  parts.push(
    rules.ask_confidence
      ? 'Before you grade, ask how sure they are with three options: Sure, Not sure, No idea.'
      : 'Do not ask how sure they are.',
  );
  parts.push(
    q.answer_key
      ? `Grade against the answer key: ${q.answer_key.ref}.`
      : 'There is no answer key. Before you grade, work out the correct answer from the student\'s material, then compare.',
  );
  parts.push(
    'Grade strictly, the way the course\'s exam would. Correct means the answer is complete and precise: the final answer and the reasoning are both right and nothing in it is wrong. If the answer states a known misconception, or something the exam would mark down as imprecise, it is at most Partly, even if the rest is right. Partly means part of it is right. Wrong means nothing important is right or the student said they do not know. If you are unsure between two grades, give the lower one. Never repeat a wrong idea from the student\'s answer as if it were right: name it and correct it. The student never grades themselves.',
  );
  parts.push(
    rules.hints_allowed === 0
      ? 'Give no hints.'
      : `Give at most ${rules.hints_allowed} hint${rules.hints_allowed > 1 ? 's' : ''}, and only if the student asks.`,
  );
  const lang = args.profile.language !== 'en' ? ` in language "${args.profile.language}"` : '';
  parts.push(
    `Then say whether it was right, give the correct answer, and explain${lang} in ${LENGTH_TEXT[rules.explain.length]}, using ${STYLE_TEXT[rules.explain.style]}.`,
  );
  const fields = ['session_id', 'step_id', 'result', 'hints_used', 'answer_shown'];
  if (rules.ask_confidence) fields.push('confidence');
  fields.push('why_wrong');
  if (q.origin === 'generated') fields.push('question_summary');
  parts.push(
    `Then call next_step with session_id "${args.sessionId}", step_id "${stepId}", result (correct, partly, wrong, or skipped if the student did not answer), hints_used, answer_shown` +
      (rules.ask_confidence ? ', confidence' : '') +
      ', and why_wrong if it was not correct (the student\'s mistake in one sentence)' +
      (q.origin === 'generated' ? ', and question_summary (your question in one short line)' : '') +
      '.',
  );

  return {
    step_id: stepId,
    kind: 'ask_question',
    progress_hint: args.progressHint,
    topic: { id: args.topic.id, name: args.topic.name, week: args.week },
    question: q,
    rules,
    instruction: parts.join(' '),
    report_with: { tool: 'next_step', fields },
    opened_at: args.now.toISOString(),
  };
}

export function buildSimpleStep(
  kind: Exclude<StepKind, 'ask_question' | 'session_summary'>,
  sessionId: string,
  instruction: (stepId: string) => string,
  fields: string[],
  now: Date,
  topic?: Step['topic'],
): Step {
  const stepId = newId('st');
  return {
    step_id: stepId,
    kind,
    ...(topic && { topic }),
    instruction: instruction(stepId),
    report_with: { tool: 'next_step', fields: ['session_id', 'step_id', ...fields] },
    opened_at: now.toISOString(),
  };
}

export function buildSummary(summary: SessionSummaryData, now: Date, suggestion?: string, pages = false): Step {
  const total = summary.correct + summary.partly + summary.wrong;
  const toReview = [...new Set(summary.results.filter((r) => r.result !== 'correct' && r.result !== 'skipped').map((r) => r.topic_name))];
  const parts: string[] = [];
  if (total === 0) {
    parts.push('The session is over and no question was answered. Say so in one sentence, kindly.');
  } else {
    parts.push(`The session is over. Show a short summary: ${summary.correct} correct, ${summary.partly} partly, ${summary.wrong} wrong.`);
    if (toReview.length > 0) parts.push(`Say these topics will come back soon: ${toReview.join(', ')}.`);
  }
  parts.push(
    suggestion
      ? `Then suggest the next step in one line, as a tutor would: ${suggestion} Also mention they can say "progress" to see where they stand.`
      : 'Then, in one line, tell the student what they can do next: "study" for another round, "progress" to see where they stand, or bring a homework question.',
  );
  if (pages && total > 0) parts.push("Then call get_progress, so the student sees today's results and where they stand on one page. Do not repeat what the page shows.");
  parts.push('Do not start a new session unless the student asks. No need to call next_step.');
  return {
    step_id: newId('st'),
    kind: 'session_summary',
    instruction: parts.join(' '),
    report_with: { tool: null, fields: [] },
    summary,
    opened_at: now.toISOString(),
  };
}

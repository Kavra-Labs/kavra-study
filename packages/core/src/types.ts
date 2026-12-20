// Record shapes. They follow the JSON Schemas in /schemas (schema_version 1).

export const SCHEMA_VERSION = 1 as const;

export type Mode = 'study' | 'learn' | 'challenge' | 'solve';
export type Result = 'correct' | 'partly' | 'wrong' | 'skipped' | 'expired';
export type Confidence = 'sure' | 'not_sure' | 'no_idea';
export type SolveOutcome = 'explained' | 'solved_alone' | 'solved_with_hints' | 'asked_show_me' | 'stopped';
export type TopicState = 'new' | 'learning' | 'shaky' | 'solid';

export interface Source {
  id: string;
  kind: 'syllabus' | 'textbook' | 'slides' | 'notes' | 'homework' | 'other';
  title: string;
  edition?: string;
  has_answer_key?: boolean;
}

export interface Location {
  source_id: string;
  ref: string;
  page_from?: number;
  page_to?: number;
}

export interface Exercise {
  source_id: string;
  ref: string;
  page?: number;
  answer_ref?: string;
  difficulty?: number;
}

export interface Topic {
  id: string;
  name: string;
  locations?: Location[];
  exercises?: Exercise[];
  emphasis?: { level: 'normal' | 'mentioned' | 'stressed'; note?: string };
  archived?: boolean;
}

export interface Week {
  number: number;
  title?: string;
  starts_on?: string;
  topics: Topic[];
}

export interface Assessment {
  name: string;
  date?: string;
  weeks: number[];
}

export interface Course {
  id: string;
  name: string;
  code?: string;
  term?: string;
  created_at?: string;
  updated_at?: string;
  sources: Source[];
  assessments?: Assessment[];
  weeks: Week[];
}

export interface CourseMap {
  schema_version: typeof SCHEMA_VERSION;
  courses: Course[];
}

export interface Profile {
  schema_version: typeof SCHEMA_VERSION;
  style: 'formulas' | 'plain_words' | 'examples' | 'visuals';
  length: 'short' | 'normal' | 'detailed';
  push: 'gentle' | 'normal' | 'hard';
  language: string;
  timezone: string;
  updated_at?: string;
}

export interface LogEntry {
  schema_version: typeof SCHEMA_VERSION;
  id: string;
  at: string;
  local_day: string;
  course_id: string;
  topic_id: string;
  session_id: string;
  step_id?: string;
  mode: Mode;
  kind: 'question' | 'solve' | 'page';
  question?: {
    origin: 'book' | 'generated';
    source_id?: string;
    ref?: string;
    summary?: string;
    difficulty: number;
    pretest?: boolean;
  };
  result?: Result;
  hints_used?: number;
  answer_shown?: boolean;
  confidence?: Confidence;
  why_wrong?: string;
  solve?: {
    problem_ref?: string;
    path: 'answer' | 'guide';
    outcome: SolveOutcome;
    hints_used?: number;
  };
}

export const DEFAULT_PROFILE: Omit<Profile, 'timezone'> = {
  schema_version: SCHEMA_VERSION,
  style: 'examples',
  length: 'normal',
  push: 'normal',
  language: 'en',
};

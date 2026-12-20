import type { Course, CourseMap, LogEntry, Profile } from './types.js';
import { SCHEMA_VERSION } from './types.js';
import type { Session } from './session.js';

/**
 * Everything the core reads and writes goes through this interface.
 * One Store holds one student's data. The hosted shell will scope a Store to the signed-in user.
 */
export interface Store {
  getMap(): Promise<CourseMap>;
  saveCourse(course: Course): Promise<void>;
  getProfile(): Promise<Profile | null>;
  saveProfile(profile: Profile): Promise<void>;
  appendLog(entry: LogEntry): Promise<void>;
  getLog(): Promise<LogEntry[]>;
  getSession(id: string): Promise<Session | null>;
  getOpenSession(): Promise<Session | null>;
  saveSession(session: Session): Promise<void>;
}

/** Keeps everything in memory. Used by tests and the prototype. */
export class MemoryStore implements Store {
  private map: CourseMap = { schema_version: SCHEMA_VERSION, courses: [] };
  private profile: Profile | null = null;
  private log: LogEntry[] = [];
  private sessions = new Map<string, Session>();

  async getMap() {
    return structuredClone(this.map);
  }
  async saveCourse(course: Course) {
    const i = this.map.courses.findIndex((c) => c.id === course.id);
    if (i >= 0) this.map.courses[i] = structuredClone(course);
    else this.map.courses.push(structuredClone(course));
  }
  async getProfile() {
    return this.profile ? structuredClone(this.profile) : null;
  }
  async saveProfile(profile: Profile) {
    this.profile = structuredClone(profile);
  }
  async appendLog(entry: LogEntry) {
    this.log.push(structuredClone(entry));
  }
  async getLog() {
    return structuredClone(this.log);
  }
  async getSession(id: string) {
    const s = this.sessions.get(id);
    return s ? structuredClone(s) : null;
  }
  async getOpenSession() {
    for (const s of this.sessions.values()) if (s.status === 'open') return structuredClone(s);
    return null;
  }
  async saveSession(session: Session) {
    this.sessions.set(session.id, structuredClone(session));
  }
}

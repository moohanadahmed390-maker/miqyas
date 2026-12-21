export type Language = 'ar' | 'en';
export type UserRole = 'student' | 'ta' | 'designer';
export type QuestionType = 'mcq' | 'true_false';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type ExamStatus = 'draft' | 'published';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'moohanadahmed390@gmail.com';

export const FIELD_LIMITS = {
  fullName: { min: 2, max: 120 },
  universityId: { min: 1, max: 40 },
  academicGroup: { min: 1, max: 80 },
  section: { min: 1, max: 40 },
  email: { min: 0, max: 160 },
  examTitle: { min: 2, max: 200 },
  courseName: { min: 2, max: 150 },
  sectionTitle: { min: 1, max: 150 },
  sourceFileName: { max: 255 },
  sourceSummary: { max: 3000 },
  questionPrompt: { min: 4, max: 1000 },
  optionText: { max: 400 },
  explanation: { min: 2, max: 1000 },
  topic: { min: 1, max: 120 },
  aiFeedback: { max: 2500 },
} as const;

export type ProgramId = 'ai' | 'cybersecurity';

export const COLLEGE_PROGRAMS: readonly {
  id: ProgramId;
  ar: string;
  en: string;
  shortAr: string;
  shortEn: string;
}[] = [
  {
    id: 'ai',
    ar: 'تكنولوجيا الذكاء الاصطناعي',
    en: 'AI Technology',
    shortAr: 'الذكاء الاصطناعي',
    shortEn: 'AI Tech',
  },
  {
    id: 'cybersecurity',
    ar: 'تكنولوجيا الأمن السيبراني',
    en: 'Cybersecurity Technology',
    shortAr: 'الأمن السيبراني',
    shortEn: 'Cybersecurity',
  },
] as const;

export function normalizeProgram(raw: unknown): ProgramId | '' {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
  if (!s) return '';
  if (
    s === 'ai' ||
    s === 'artificial intelligence' ||
    s === 'ai technology' ||
    s.includes('ذكاء') ||
    s.includes('الذكاء') ||
    /\bai\b/.test(s)
  ) {
    return 'ai';
  }
  if (
    s === 'cybersecurity' ||
    s === 'cyber' ||
    s === 'cyber security' ||
    s.includes('سيبران') ||
    s.includes('الامن السيبراني') ||
    s.includes('امن سيبراني') ||
    s.includes('سيبر')
  ) {
    return 'cybersecurity';
  }
  return '';
}

export function getProgramLabel(program: unknown, lang: Language, short = false): string {
  const id = normalizeProgram(program);
  if (!id) return '';
  const found = COLLEGE_PROGRAMS.find((p) => p.id === id);
  if (!found) return '';
  if (short) return lang === 'ar' ? found.shortAr : found.shortEn;
  return lang === 'ar' ? found.ar : found.en;
}

export interface SessionUser {
  id: string;
  role: UserRole;
  code: string;
  fullName: string;
  academicGroup: string;
  program?: ProgramId | '';
  section?: string;
  email: string;
  mustChangePassword?: boolean;
}

export interface ManagedAccount {
  id: string;
  role: UserRole;
  code: string;
  fullName: string;
  academicGroup: string;
  program?: ProgramId | '';
  section: string;
  email: string;
  department: string;
  mustChangePassword?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type LockReason = 'fullscreen_exit' | 'tab_switch' | 'window_blur' | 'manual_exit' | 'page_exit';

export interface ExamLock {
  id: string;
  examId: string;
  examTitle: string;
  courseName: string;
  examCreatedBy?: string;
  examCreatorName?: string;
  userId: string;
  studentName: string;
  studentCode: string;
  studentSection?: string;
  academicGroup: string;
  reason: LockReason;
  lockedAt: string;
  unlockedAt?: string;
  unlockedBy?: string;
  status: 'locked' | 'unlocked';
}

export interface UserProfile {
  uid: string;
  fullName: string;
  universityId: string;
  academicGroup: string;
  program?: ProgramId | '';
  section?: string;
  email: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Exam {
  id: string;
  title: string;
  courseName: string;
  sectionTitle: string;
  language: Language;
  difficulty: Difficulty;
  durationMinutes: number;
  status: ExamStatus;
  questionCount: number;
  mcqRatio: number;
  topics: string[];
  targetProgram?: ProgramId | '';
  targetSections?: string[];
  sourceFileName: string;
  sourceSummary: string;
  isDemo: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Question {
  id: string;
  examId: string;
  order: number;
  type: QuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: Difficulty;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DraftQuestion {
  tempId: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: Difficulty;
}

export interface AttemptAnswer {
  questionId: string;
  prompt: string;
  topic: string;
  type: QuestionType;
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
}

export interface Attempt {
  id: string;
  examId: string;
  examTitle: string;
  courseName: string;
  sectionTitle: string;
  userId: string;
  studentName: string;
  universityId: string;
  academicGroup: string;
  answers: AttemptAnswer[];
  score: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  timeSpentSeconds: number;
  masteredTopics: string[];
  reviewTopics: string[];
  aiFeedback: string;
  isDemo: boolean;
  submittedAt?: { toDate?: () => Date; seconds?: number } | Date | string;
}

export function formatAttemptDate(value: Attempt['submittedAt'], lang: Language): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof value.toDate === 'function') {
    date = value.toDate();
  } else if (typeof value === 'object' && value !== null && 'seconds' in value && typeof value.seconds === 'number') {
    date = new Date(value.seconds * 1000);
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string') {
    date = new Date(value);
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function sanitizeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function normalizeSection(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^(سيكشن|سكشن|section|sec)\s*[-:#]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

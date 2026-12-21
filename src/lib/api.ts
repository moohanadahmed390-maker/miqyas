import type {
  Attempt,
  Difficulty,
  DraftQuestion,
  Exam,
  ExamLock,
  Language,
  LockReason,
  ManagedAccount,
  Question,
  SessionUser,
  UserRole,
} from '../types';
import type { ThemeId } from './themes';

// Keep auth token strictly in JS memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'Miqyas-App');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  const text = await res.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed === 'object' && parsed !== null && 'error' in parsed && typeof (parsed as { error: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

export interface AuthResponse {
  token: string;
  user: SessionUser;
}

export async function fetchAuthStatus(): Promise<{
  designerMode: 'env' | 'claimed' | 'unclaimed';
  siteTheme?: ThemeId;
}> {
  return apiRequest('/api/auth/status');
}

export async function updateSiteThemeApi(theme: ThemeId): Promise<ThemeId> {
  const data = await apiRequest<{ siteTheme: ThemeId }>('/api/designer/theme', {
    method: 'PATCH',
    body: JSON.stringify({ theme }),
  });
  return data.siteTheme;
}

export async function fetchCurrentUser(): Promise<SessionUser | null> {
  try {
    const data = await apiRequest<{ user: SessionUser }>('/api/auth/me');
    return data.user;
  } catch {
    return null;
  }
}

export async function logoutSessionApi(): Promise<void> {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } finally {
    setAuthToken(null);
  }
}

export async function loginWithCode(role: 'student' | 'ta', code: string, password: string): Promise<AuthResponse> {
  const data = await apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ role, code, password }),
  });
  setAuthToken(data.token);
  return data;
}

export async function claimDesignerPassword(passcode: string): Promise<AuthResponse> {
  const data = await apiRequest<AuthResponse>('/api/auth/designer/claim', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
  setAuthToken(data.token);
  return data;
}

export async function loginDesigner(passcode: string): Promise<AuthResponse> {
  const data = await apiRequest<AuthResponse>('/api/auth/designer/login', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
  setAuthToken(data.token);
  return data;
}

export async function updateMyProfile(payload: {
  fullName: string;
  academicGroup: string;
  email: string;
}): Promise<SessionUser> {
  const data = await apiRequest<{ user: SessionUser }>('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function changeMyPasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<SessionUser | undefined> {
  const data = await apiRequest<{ ok: boolean; user?: SessionUser }>('/api/auth/password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export function clearSession() {
  setAuthToken(null);
}

// ─── Designer Account Management APIs ───
export async function listAccounts(role?: UserRole): Promise<ManagedAccount[]> {
  const qs = role && role !== 'designer' ? `?role=${encodeURIComponent(role)}` : '';
  const data = await apiRequest<{ accounts: ManagedAccount[] }>(`/api/designer/accounts${qs}`);
  return data.accounts;
}

export async function createAccount(payload: {
  role: 'student' | 'ta';
  code: string;
  password: string;
  fullName: string;
  academicGroup: string;
  program?: ProgramId | '';
  section?: string;
  email?: string;
  department?: string;
}): Promise<ManagedAccount> {
  const data = await apiRequest<{ account: ManagedAccount }>('/api/designer/accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.account;
}

export async function updateAccount(
  id: string,
  payload: {
    code?: string;
    fullName?: string;
    academicGroup?: string;
    program?: ProgramId | '';
    section?: string;
    email?: string;
    department?: string;
    newPassword?: string;
  },
): Promise<ManagedAccount> {
  const data = await apiRequest<{ account: ManagedAccount }>(`/api/designer/accounts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.account;
}

export async function deleteAccount(id: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/designer/accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export interface ParsedStudentCandidate {
  code: string;
  fullName: string;
  program?: ProgramId | '';
  section: string;
  academicGroup: string;
  email: string;
  alreadyExists?: boolean;
}

export async function parseStudentsPdfApi(formData: FormData): Promise<{
  students: ParsedStudentCandidate[];
  notes: string;
  sourceFileName: string;
  totalFound: number;
}> {
  return apiRequest('/api/designer/students/parse-pdf', {
    method: 'POST',
    body: formData,
  });
}

export async function bulkImportStudentsApi(
  students: Array<{
    code: string;
    fullName: string;
    program?: ProgramId | '';
    section: string;
    academicGroup?: string;
    email?: string;
  }>,
): Promise<{
  createdCount: number;
  skippedCount: number;
  invalidCount: number;
  created: Array<{ code: string; fullName: string; section: string }>;
  skipped: Array<{ code: string; fullName: string; reason: string }>;
  invalid: Array<{ code: string; fullName: string; reason: string }>;
}> {
  return apiRequest('/api/designer/students/bulk-import', {
    method: 'POST',
    body: JSON.stringify({ students }),
  });
}

export interface CleanupSummary {
  ranAt: string;
  trigger: 'scheduled' | 'manual';
  removedUnlockedLocks: number;
  removedOrphanQuestions: number;
  removedOrphanLocks: number;
  removedOldLogs: number;
  removedRateBuckets?: number;
  preservedAccounts: number;
  preservedExams: number;
  preservedAttempts: number;
}

export interface MaintenanceStats {
  accounts: number;
  exams: number;
  questions: number;
  attempts: number;
  activeLocks: number;
  staleUnlockedLocks: number;
  orphanQuestions: number;
  lastCleanup: CleanupSummary | null;
  retentionDays: number;
}

export async function fetchMaintenanceStatsApi(): Promise<{
  stats: MaintenanceStats;
  activeRateBuckets: number;
}> {
  return apiRequest('/api/designer/maintenance/stats');
}

export async function runCleanupApi(): Promise<{
  result: CleanupSummary;
  stats: MaintenanceStats;
}> {
  return apiRequest('/api/designer/cleanup', { method: 'POST' });
}

export async function downloadBackupApi(): Promise<void> {
  const headers = new Headers();
  headers.set('X-Requested-With', 'Miqyas-App');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const res = await fetch('/api/designer/backup', { headers, credentials: 'include' });
  if (!res.ok) {
    throw new Error(`Backup download failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `miqyas_backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ─── Exams & Questions APIs ───
export async function fetchExamsApi(): Promise<Exam[]> {
  const data = await apiRequest<{ exams: Exam[] }>('/api/exams');
  return data.exams;
}

export async function fetchExamQuestionsApi(examId: string, review = false): Promise<Question[]> {
  const qs = review ? '?review=1' : '';
  const data = await apiRequest<{ questions: Question[] }>(`/api/exams/${encodeURIComponent(examId)}/questions${qs}`);
  return data.questions;
}

export interface SectionsDirectory {
  sections: string[];
  sectionsByProgram: Record<ProgramId, string[]>;
}

export async function fetchStudentSectionsApi(): Promise<SectionsDirectory> {
  const data = await apiRequest<{
    sections: string[];
    sectionsByProgram?: Record<ProgramId, string[]>;
  }>('/api/sections');
  return {
    sections: data.sections || [],
    sectionsByProgram: data.sectionsByProgram || { ai: [], cybersecurity: [] },
  };
}

export async function saveExamApi(payload: {
  title: string;
  courseName: string;
  sectionTitle: string;
  language: Language;
  difficulty: Difficulty;
  durationMinutes: number;
  status: 'draft' | 'published';
  mcqRatio: number;
  topics: string[];
  targetProgram?: ProgramId | '';
  targetSections?: string[];
  sourceFileName: string;
  sourceSummary: string;
  questions: DraftQuestion[];
}): Promise<Exam> {
  const data = await apiRequest<{ exam: Exam }>('/api/exams', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.exam;
}

export async function updateExamStatusApi(examId: string, status: 'draft' | 'published'): Promise<Exam> {
  const data = await apiRequest<{ exam: Exam }>(`/api/exams/${encodeURIComponent(examId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return data.exam;
}

export async function deleteExamApi(examId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/exams/${encodeURIComponent(examId)}`, {
    method: 'DELETE',
  });
}

export async function generateFromPdfApi(formData: FormData): Promise<{
  title: string;
  summary: string;
  topics: string[];
  sourceFileName: string;
  questions: Omit<DraftQuestion, 'tempId'>[];
}> {
  return apiRequest('/api/exams/generate-from-pdf', {
    method: 'POST',
    body: formData,
  });
}

export async function regenerateQuestionApi(payload: {
  courseName: string;
  sectionTitle: string;
  topic: string;
  currentPrompt: string;
  sourceSummary: string;
  type: 'mcq' | 'true_false';
  difficulty: Difficulty;
  language: Language;
}): Promise<{ question: Omit<DraftQuestion, 'tempId'> }> {
  return apiRequest('/api/questions/regenerate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ─── Attempts & Analytics APIs ───
export async function fetchAttemptsApi(): Promise<Attempt[]> {
  const data = await apiRequest<{ attempts: Attempt[] }>('/api/attempts');
  return data.attempts;
}

export async function submitAttemptApi(payload: {
  examId: string;
  selections: Record<string, number>;
  elapsedSeconds: number;
}): Promise<{ attempt: Attempt; questions: Question[] }> {
  return apiRequest('/api/attempts/submit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function refreshAttemptFeedbackApi(attemptId: string, language: Language): Promise<string> {
  const data = await apiRequest<{ feedback: string }>(`/api/attempts/${encodeURIComponent(attemptId)}/feedback`, {
    method: 'POST',
    body: JSON.stringify({ language }),
  });
  return data.feedback;
}

export async function generateCohortBriefApi(payload: {
  language: Language;
  examTitle: string;
  totalAttempts: number;
  averageScore: number;
  passRate: number;
  weakTopics: Array<{ topic: string; accuracy: number; total: number }>;
  topMissed: Array<{ topic: string; missedPct: number; prompt: string }>;
}): Promise<string> {
  const data = await apiRequest<{ insight: string }>('/api/analytics/cohort-insights', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.insight;
}

export async function seedSampleDataApi(): Promise<void> {
  await apiRequest('/api/demo/seed', { method: 'POST' });
}

export async function clearSampleDataApi(): Promise<void> {
  await apiRequest('/api/demo/clear', { method: 'DELETE' });
}

// ─── Exam Proctoring Locks APIs ───
export async function fetchMyLocksApi(): Promise<ExamLock[]> {
  const data = await apiRequest<{ locks: ExamLock[] }>('/api/exams/locks/mine');
  return data.locks;
}

export async function lockExamApi(examId: string, reason: LockReason): Promise<ExamLock> {
  const data = await apiRequest<{ lock: ExamLock }>(`/api/exams/${encodeURIComponent(examId)}/lock`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return data.lock;
}

export function lockExamKeepalive(examId: string, reason: LockReason): void {
  try {
    void fetch(`/api/exams/${encodeURIComponent(examId)}/lock`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'Miqyas-App',
      },
      body: JSON.stringify({ reason }),
    }).catch(() => {});
  } catch {
    // Ignore unload transport failures
  }
}

export async function fetchAllLocksApi(): Promise<ExamLock[]> {
  const data = await apiRequest<{ locks: ExamLock[] }>('/api/locks');
  return data.locks;
}

export async function unlockExamLockApi(lockId: string): Promise<ExamLock> {
  const data = await apiRequest<{ lock: ExamLock }>(`/api/locks/${encodeURIComponent(lockId)}/unlock`, {
    method: 'POST',
  });
  return data.lock;
}


import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  claimDesignerPasscode,
  createSafeBackupSnapshot,
  createSessionToken,
  getDesignerAuthStatus,
  getStoreIndexes,
  getStoreStats,
  hashPassword,
  loadStore,
  makeId,
  normalizeCode,
  normalizeProgram,
  normalizeSection,
  parseSectionList,
  persistStore,
  PROGRAM_LABELS,
  resolveAccountProgram,
  runDatabaseCleanup,
  seedSampleExamIntoStore,
  toPublicAccount,
  verifyDesignerPasscode,
  verifyPassword,
  verifySessionToken,
  VALID_THEME_IDS,
  type Difficulty,
  type Language,
  type LockReason,
  type ProgramId,
  type QuestionType,
  type SessionPayload,
  type StoredAttempt,
  type StoredAttemptAnswer,
  type StoredExam,
  type StoredExamLock,
  type StoredQuestion,
  type ThemeId,
  type UserRole,
} from './server/store.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// Baseline HTTP security headers (compatible with embedded preview iframes)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

// Simple in-memory rate limiter for auth & AI endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function makeRateLimiter(maxPerMin: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.path}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= maxPerMin) {
      return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
    }
    bucket.count += 1;
    return next();
  };
}

const aiRateLimit = makeRateLimiter(20);
const authRateLimit = makeRateLimiter(25);

// Periodically prune expired in-memory rate-limit entries to prevent memory growth
const rateSweepTimer = setInterval(() => {
  const now = Date.now();
  rateBuckets.forEach((bucket, key) => {
    if (now > bucket.resetAt) rateBuckets.delete(key);
  });
}, 5 * 60_000);
rateSweepTimer.unref?.();

function parsePaginationParams(query: Request['query']): {
  paginated: boolean;
  page: number;
  limit: number;
} {
  const hasPage = query.page !== undefined;
  const hasLimit = query.limit !== undefined;
  if (!hasPage && !hasLimit) return { paginated: false, page: 1, limit: 1000 };
  const page = Math.max(1, Math.min(10000, Number.parseInt(String(query.page || '1'), 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(String(query.limit || '25'), 10) || 25));
  return { paginated: true, page, limit };
}

const SESSION_COOKIE_NAME = 'miqyas_session';
const SESSION_MAX_AGE_SEC = 12 * 60 * 60;

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function setSessionCookie(res: Response, token: string) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${SESSION_MAX_AGE_SEC}`,
  );
}

function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`,
  );
}

function passesCookieCsrfCheck(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'Miqyas-App') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const directHost = String(req.headers.host || '').trim().toLowerCase();
    return Boolean(originHost && (originHost === forwardedHost || originHost === directHost));
  } catch {
    return false;
  }
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME] || '';

    const usedCookie = !bearerToken && Boolean(cookieToken);
    const token = bearerToken || cookieToken;
    const payload = verifySessionToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    if (usedCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      if (!passesCookieCsrfCheck(req)) {
        return res.status(403).json({ error: 'Cross-origin request blocked.' });
      }
    }
    if (allowedRoles && !allowedRoles.includes(payload.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    // Immediately revoke sessions if a student/TA account was deleted by the Designer
    if (payload.role !== 'designer') {
      const { accountsById } = getStoreIndexes();
      if (!accountsById.has(payload.sub)) {
        clearSessionCookie(res);
        return res.status(401).json({ error: 'Account no longer exists. Please sign in again.' });
      }
    }
    req.session = payload;
    return next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf')) {
      return cb(new Error('Only PDF files are accepted.'));
    }
    cb(null, true);
  },
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const status = typeof error === 'object' && error !== null && 'status' in error ? Number((error as { status: unknown }).status) : 0;
  return status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('rate limit');
}

function parseJsonSafe<T>(rawText: string | undefined): T {
  const trimmed = (rawText || '{}').trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(unfenced || '{}') as T;
}

async function createResilientInteraction(
  ai: GoogleGenAI,
  params: Record<string, unknown>,
  primaryModel: 'gemini-helium' | 'gemini-3.5-flash-lite' = 'gemini-helium',
): Promise<{ output_text?: string }> {
  try {
    return (await ai.interactions.create({
      ...(params as Parameters<GoogleGenAI['interactions']['create']>[0]),
      model: primaryModel,
      stream: false,
    })) as { output_text?: string };
  } catch (err) {
    if (primaryModel !== 'gemini-3.5-flash-lite' && isQuotaError(err)) {
      const { generation_config: _ignored, ...fallbackParams } = params;
      return (await ai.interactions.create({
        ...(fallbackParams as Parameters<GoogleGenAI['interactions']['create']>[0]),
        model: 'gemini-3.5-flash-lite',
        stream: false,
      })) as { output_text?: string };
    }
    throw err;
  }
}

function formatAiError(error: unknown): { status: number; message: string } {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: 'مفتاح خدمة الذكاء الاصطناعي غير مضبوط في Settings > Secrets.' };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return { status: 403, message: 'يرجى التحقق من مفتاح Gemini API في لوحة Settings > Secrets.' };
  }
  if (isQuotaError(error)) {
    return {
      status: 429,
      message: 'تم الوصول للحد اليومي للذكاء الاصطناعي على الباقة المجانية. يرجى المحاولة لاحقاً أو ترقية المفتاح من Settings > Secrets.',
    };
  }
  return { status: 500, message: msg || 'فشل الاتصال بخدمة الذكاء الاصطناعي.' };
}

interface GeneratedQuestionPayload {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: Difficulty;
}

function sanitizeQuestion(
  raw: Partial<GeneratedQuestionPayload>,
  lang: Language,
  fallbackDiff: Difficulty,
): GeneratedQuestionPayload | null {
  const type: QuestionType = raw.type === 'true_false' ? 'true_false' : 'mcq';
  const prompt = String(raw.prompt || '').trim().slice(0, 950);
  if (prompt.length < 4) return null;

  let options: string[] = [];
  let correctIndex = Number.isInteger(raw.correctIndex) ? Number(raw.correctIndex) : 0;

  if (type === 'true_false') {
    options = lang === 'ar' ? ['صحيح', 'خطأ'] : ['True', 'False'];
    correctIndex = correctIndex === 1 ? 1 : 0;
  } else {
    const incomingOpts = Array.isArray(raw.options)
      ? raw.options.map((o) => String(o || '').trim().slice(0, 380)).filter(Boolean)
      : [];
    if (incomingOpts.length < 4) return null;
    options = incomingOpts.slice(0, 4);
    if (correctIndex < 0 || correctIndex > 3) correctIndex = 0;
  }

  const explanation = String(
    raw.explanation ||
      (lang === 'ar'
        ? 'الإجابة الصحيحة موضحة في نص المحاضرة.'
        : 'Correct answer is supported by the lecture content.'),
  )
    .trim()
    .slice(0, 950);
  const topic = String(raw.topic || (lang === 'ar' ? 'موضوع عام' : 'General Topic')).trim().slice(0, 110);
  const difficulty: Difficulty =
    raw.difficulty === 'easy' || raw.difficulty === 'hard' || raw.difficulty === 'medium'
      ? raw.difficulty
      : fallbackDiff;

  return { type, prompt, options, correctIndex, explanation, topic, difficulty };
}

function isPdfBuffer(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

function toAsciiDigits(input: string): string {
  return String(input || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

function sessionToPublicUser(session: SessionPayload) {
  if (session.role !== 'designer') {
    const live = getStoreIndexes().accountsById.get(session.sub);
    if (live) {
      return {
        id: live.id,
        role: live.role,
        code: live.code,
        fullName: live.fullName,
        academicGroup: live.academicGroup,
        section: live.section || '',
        email: live.email,
        mustChangePassword: Boolean(live.mustChangePassword),
      };
    }
  }
  return {
    id: session.sub,
    role: session.role,
    code: session.code,
    fullName: session.fullName,
    academicGroup: session.academicGroup,
    program: session.program || '',
    section: session.section || '',
    email: session.email,
    mustChangePassword: Boolean(session.mustChangePassword),
  };
}

function isStudentEligibleForExam(exam: StoredExam, userId: string): boolean {
  const targetProgram = normalizeProgram(exam.targetProgram);
  const targets = Array.isArray(exam.targetSections) ? exam.targetSections : [];
  if (!targetProgram && targets.length === 0) return true;

  const student = getStoreIndexes().accountsById.get(userId);
  if (!student) return false;

  if (targetProgram) {
    const studentProgram = resolveAccountProgram(student);
    if (studentProgram !== targetProgram) return false;
  }

  if (targets.length > 0) {
    const studentNorm = normalizeSection(student.section || '');
    if (!studentNorm) return false;
    if (!targets.some((sec) => normalizeSection(sec) === studentNorm)) return false;
  }

  return true;
}

// ─── Health & Auth Status ───
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY) });
});

app.get('/api/auth/status', (_req, res) => {
  const designer = getDesignerAuthStatus();
  const store = loadStore();
  res.json({
    designerMode: designer.mode,
    siteTheme: store.siteTheme && VALID_THEME_IDS.includes(store.siteTheme) ? store.siteTheme : 'classic',
  });
});

// ─── Student / TA Login (Code + Password; single-character/digit code supported) ───
app.post('/api/auth/login', authRateLimit, (req: Request, res: Response) => {
  const role = req.body.role === 'ta' ? 'ta' : req.body.role === 'student' ? 'student' : null;
  const rawCode = String(req.body.code ?? '').trim();
  const password = String(req.body.password ?? '');

  if (!role || rawCode.length < 1 || rawCode.length > 40 || password.length < 1) {
    return res.status(400).json({ error: 'Invalid code or password.' });
  }

  const store = loadStore();
  const norm = normalizeCode(rawCode);
  const account = store.accounts.find((a) => a.role === role && a.normalizedCode === norm);

  if (!account || !verifyPassword(password, account.passwordSalt, account.passwordHash)) {
    return res.status(401).json({ error: 'الكود أو كلمة السر غير صحيحة / Invalid code or password.' });
  }

  const resolvedProgram = resolveAccountProgram(account);
  const token = createSessionToken({
    sub: account.id,
    role: account.role,
    code: account.code,
    fullName: account.fullName,
    academicGroup: account.academicGroup,
    program: resolvedProgram,
    section: account.section || '',
    email: account.email,
    mustChangePassword: Boolean(account.mustChangePassword),
  });

  setSessionCookie(res, token);
  return res.json({
    token,
    user: {
      id: account.id,
      role: account.role,
      code: account.code,
      fullName: account.fullName,
      academicGroup: account.academicGroup,
      program: resolvedProgram,
      section: account.section || '',
      email: account.email,
      mustChangePassword: Boolean(account.mustChangePassword),
    },
  });
});

// ─── Designer One-Time Claim (only when DESIGNER_PASSCODE env is unset and unclaimed) ───
app.post('/api/auth/designer/claim', authRateLimit, (req: Request, res: Response) => {
  const status = getDesignerAuthStatus();
  if (status.mode !== 'unclaimed') {
    return res.status(409).json({ error: 'Designer passcode is already configured.' });
  }
  const passcode = String(req.body.passcode ?? '').trim();
  if (passcode.length < 4 || passcode.length > 128) {
    return res.status(400).json({ error: 'Passcode must be between 4 and 128 characters.' });
  }
  try {
    claimDesignerPasscode(passcode);
    const token = createSessionToken({
      sub: 'designer_root',
      role: 'designer',
      code: 'DESIGNER',
      fullName: 'المصمم / Designer',
      academicGroup: 'إدارة النظام',
      section: '',
      email: '',
    });
    setSessionCookie(res, token);
    return res.json({
      token,
      user: {
        id: 'designer_root',
        role: 'designer' as const,
        code: 'DESIGNER',
        fullName: 'المصمم / Designer',
        academicGroup: 'إدارة النظام',
        section: '',
        email: '',
      },
    });
  } catch (err) {
    return res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to claim passcode.' });
  }
});

// ─── Designer Login (Password Only) ───
app.post('/api/auth/designer/login', authRateLimit, (req: Request, res: Response) => {
  const status = getDesignerAuthStatus();
  if (status.mode === 'unclaimed') {
    return res.status(409).json({ error: 'Designer passcode not initialized yet. Please set it up first.' });
  }
  const passcode = String(req.body.passcode ?? '');
  if (!passcode || !verifyDesignerPasscode(passcode)) {
    return res.status(401).json({ error: 'كلمة سر المصمم غير صحيحة / Invalid designer passcode.' });
  }

  const token = createSessionToken({
    sub: 'designer_root',
    role: 'designer',
    code: 'DESIGNER',
    fullName: 'المصمم / Designer',
    academicGroup: 'إدارة النظام',
    section: '',
    email: '',
  });
  setSessionCookie(res, token);
  return res.json({
    token,
    user: {
      id: 'designer_root',
      role: 'designer' as const,
      code: 'DESIGNER',
      fullName: 'المصمم / Designer',
      academicGroup: 'إدارة النظام',
      section: '',
      email: '',
    },
  });
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res: Response) => {
  res.json({ user: sessionToPublicUser(req.session!) });
});

app.patch('/api/auth/profile', requireAuth(['student', 'ta']), (_req: AuthedRequest, res: Response) => {
  return res.status(403).json({
    error: 'لا يمكن للطالب أو المعيد تعديل البيانات الشخصية. يمكنك تغيير كلمة السر فقط.',
  });
});

app.post('/api/auth/password', requireAuth(['student', 'ta']), authRateLimit, (req: AuthedRequest, res: Response) => {
  const session = req.session!;
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');

  if (!currentPassword) {
    return res.status(400).json({ error: 'يرجى إدخال كلمة السر الحالية.' });
  }
  if (newPassword.length < 4 || newPassword.length > 128) {
    return res.status(400).json({ error: 'كلمة السر الجديدة يجب ألا تقل عن 4 أحرف.' });
  }

  const store = loadStore();
  const idx = store.accounts.findIndex((a) => a.id === session.sub);
  if (idx === -1) {
    return res.status(404).json({ error: 'Account not found.' });
  }

  const account = store.accounts[idx];
  if (!verifyPassword(currentPassword, account.passwordSalt, account.passwordHash)) {
    return res.status(401).json({ error: 'كلمة السر الحالية غير صحيحة.' });
  }
  if (normalizeCode(newPassword) === account.normalizedCode) {
    return res.status(400).json({ error: 'يرجى اختيار كلمة سر جديدة مختلفة عن كودك الجامعي.' });
  }

  const { salt, hash } = hashPassword(newPassword);
  const updatedAccount = {
    ...account,
    passwordSalt: salt,
    passwordHash: hash,
    mustChangePassword: false,
    updatedAt: new Date().toISOString(),
  };
  store.accounts[idx] = updatedAccount;
  persistStore(store);

  return res.json({
    ok: true,
    user: {
      id: updatedAccount.id,
      role: updatedAccount.role,
      code: updatedAccount.code,
      fullName: updatedAccount.fullName,
      academicGroup: updatedAccount.academicGroup,
      program: resolveAccountProgram(updatedAccount),
      section: updatedAccount.section || '',
      email: updatedAccount.email,
      mustChangePassword: false,
    },
  });
});

// ─── Designer Site Theme Setting ───
app.patch('/api/designer/theme', requireAuth(['designer']), (req: AuthedRequest, res: Response) => {
  const rawTheme = String(req.body?.theme ?? '').trim() as ThemeId;
  if (!VALID_THEME_IDS.includes(rawTheme)) {
    return res.status(400).json({ error: 'Invalid theme selection.' });
  }
  const store = loadStore();
  store.siteTheme = rawTheme;
  persistStore(store);
  return res.json({ siteTheme: rawTheme });
});

// ─── Designer Maintenance: Stats, Safe Backup & Cleanup ───
app.get('/api/designer/maintenance/stats', requireAuth(['designer']), (_req: AuthedRequest, res: Response) => {
  return res.json({ stats: getStoreStats(), activeRateBuckets: rateBuckets.size });
});

app.get('/api/designer/backup', requireAuth(['designer']), (_req: AuthedRequest, res: Response) => {
  const snapshot = createSafeBackupSnapshot();
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="miqyas_backup_${stamp}.json"`);
  return res.send(JSON.stringify(snapshot, null, 2));
});

app.post('/api/designer/cleanup', requireAuth(['designer']), (_req: AuthedRequest, res: Response) => {
  const now = Date.now();
  let removedRateBuckets = 0;
  rateBuckets.forEach((bucket, key) => {
    if (now > bucket.resetAt) {
      rateBuckets.delete(key);
      removedRateBuckets += 1;
    }
  });
  const result = runDatabaseCleanup('manual');
  return res.json({ result: { ...result, removedRateBuckets }, stats: getStoreStats() });
});

// ─── Designer Account Management (Add/Edit/Delete TAs & Students) ───
app.get('/api/designer/accounts', requireAuth(['designer']), (req: AuthedRequest, res: Response) => {
  const roleFilter = req.query.role === 'ta' || req.query.role === 'student' ? req.query.role : null;
  const store = loadStore();
  const full = store.accounts
    .filter((a) => (!roleFilter ? true : a.role === roleFilter))
    .sort((a, b) => (a.role === b.role ? a.code.localeCompare(b.code) : a.role === 'ta' ? -1 : 1))
    .map(toPublicAccount);

  const { paginated, page, limit } = parsePaginationParams(req.query);
  if (!paginated) {
    return res.json({ accounts: full, pagination: { page: 1, limit: full.length, total: full.length, totalPages: 1 } });
  }
  const start = (page - 1) * limit;
  const sliced = full.slice(start, start + limit);
  return res.json({
    accounts: sliced,
    pagination: { page, limit, total: full.length, totalPages: Math.max(1, Math.ceil(full.length / limit)) },
  });
});

app.post('/api/designer/accounts', requireAuth(['designer']), (req: AuthedRequest, res: Response) => {
  const role = req.body.role === 'ta' ? 'ta' : req.body.role === 'student' ? 'student' : null;
  const code = String(req.body.code ?? '').trim().slice(0, 40);
  const password = String(req.body.password ?? '');
  const fullName = String(req.body.fullName ?? '').trim().slice(0, 120);
  const academicGroup = String(req.body.academicGroup ?? '').trim().slice(0, 80);
  const program = normalizeProgram(req.body.program) || normalizeProgram(academicGroup);
  const section = String(req.body.section ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const email = String(req.body.email ?? '').trim().slice(0, 160);
  const department = String(req.body.department ?? '').trim().slice(0, 120);

  if (!role) {
    return res.status(400).json({ error: 'Account role must be student or ta.' });
  }
  // Explicitly allow single-digit/single-character TA (and student) codes!
  if (code.length < 1) {
    return res.status(400).json({ error: 'الكود مطلوب (يمكن أن يكون رقماً واحداً أو أكثر).' });
  }
  if (password.length < 4 || password.length > 128) {
    return res.status(400).json({ error: 'كلمة السر يجب أن لا تقل عن 4 أحرف.' });
  }
  if (fullName.length < 2) {
    return res.status(400).json({ error: 'الاسم الكامل مطلوب.' });
  }
  if (role === 'student' && !program) {
    return res.status(400).json({ error: 'يرجى اختيار البرنامج الدراسي للطالب (الذكاء الاصطناعي أو الأمن السيبراني).' });
  }
  if (role === 'student' && section.length < 1) {
    return res.status(400).json({ error: 'السيكشن مطلوب عند إنشاء حساب الطالب.' });
  }

  const store = loadStore();
  const norm = normalizeCode(code);
  const duplicate = store.accounts.find((a) => a.role === role && a.normalizedCode === norm);
  if (duplicate) {
    return res.status(409).json({
      error:
        role === 'ta'
          ? 'يوجد معيد مسجل بنفس هذا الكود بالفعل.'
          : 'يوجد طالب مسجل بنفس هذا الكود بالفعل.',
    });
  }

  const now = new Date().toISOString();
  const { salt, hash } = hashPassword(password);
  const resolvedGroup =
    academicGroup ||
    (program ? PROGRAM_LABELS[program].ar : role === 'ta' ? 'هيئة معاونة' : 'عام');
  const account = {
    id: makeId(role === 'ta' ? 'ta' : 'stu'),
    role,
    code,
    normalizedCode: norm,
    fullName,
    academicGroup: resolvedGroup,
    program: role === 'student' ? program : program || '',
    section: role === 'student' ? section : '',
    email,
    department,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: now,
    updatedAt: now,
  } as const;

  store.accounts.unshift({ ...account });
  persistStore(store);

  return res.status(201).json({ account: toPublicAccount({ ...account }) });
});

app.patch('/api/designer/accounts/:id', requireAuth(['designer']), (req: AuthedRequest, res: Response) => {
  const id = String(req.params.id || '').trim();
  const store = loadStore();
  const idx = store.accounts.findIndex((a) => a.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Account not found.' });
  }

  const current = store.accounts[idx];
  const nextCode = req.body.code !== undefined ? String(req.body.code).trim().slice(0, 40) : current.code;
  if (nextCode.length < 1) {
    return res.status(400).json({ error: 'Code cannot be empty.' });
  }
  const nextNorm = normalizeCode(nextCode);
  const conflict = store.accounts.find((a) => a.id !== id && a.role === current.role && a.normalizedCode === nextNorm);
  if (conflict) {
    return res.status(409).json({ error: 'Another account with this role already uses that code.' });
  }

  let passwordSalt = current.passwordSalt;
  let passwordHash = current.passwordHash;
  if (req.body.newPassword !== undefined && String(req.body.newPassword).length > 0) {
    const newPass = String(req.body.newPassword);
    if (newPass.length < 4 || newPass.length > 128) {
      return res.status(400).json({ error: 'New password must be at least 4 characters.' });
    }
    const hashed = hashPassword(newPass);
    passwordSalt = hashed.salt;
    passwordHash = hashed.hash;
  }

  let nextSection = current.section || '';
  if (current.role === 'student' && req.body.section !== undefined) {
    const cleaned = String(req.body.section).trim().replace(/\s+/g, ' ').slice(0, 40);
    if (cleaned.length < 1) {
      return res.status(400).json({ error: 'السيكشن مطلوب لحساب الطالب.' });
    }
    nextSection = cleaned;
  }

  const nextAcademicGroup =
    req.body.academicGroup !== undefined ? String(req.body.academicGroup).trim().slice(0, 80) : current.academicGroup;
  let nextProgram = resolveAccountProgram(current);
  if (req.body.program !== undefined) {
    const parsed = normalizeProgram(req.body.program);
    if (current.role === 'student' && !parsed) {
      return res.status(400).json({ error: 'يرجى اختيار البرنامج الدراسي للطالب.' });
    }
    nextProgram = parsed;
  } else if (!nextProgram && nextAcademicGroup) {
    nextProgram = normalizeProgram(nextAcademicGroup);
  }

  const updated = {
    ...current,
    code: nextCode,
    normalizedCode: nextNorm,
    fullName: req.body.fullName !== undefined ? String(req.body.fullName).trim().slice(0, 120) || current.fullName : current.fullName,
    academicGroup: nextAcademicGroup || (nextProgram ? PROGRAM_LABELS[nextProgram].ar : current.academicGroup),
    program: nextProgram,
    section: nextSection,
    email: req.body.email !== undefined ? String(req.body.email).trim().slice(0, 160) : current.email,
    department: req.body.department !== undefined ? String(req.body.department).trim().slice(0, 120) : current.department,
    passwordSalt,
    passwordHash,
    updatedAt: new Date().toISOString(),
  };

  store.accounts[idx] = updated;
  persistStore(store);

  return res.json({ account: toPublicAccount(updated) });
});

app.delete('/api/designer/accounts/:id', requireAuth(['designer']), (req: AuthedRequest, res: Response) => {
  const id = String(req.params.id || '').trim();
  const store = loadStore();
  const before = store.accounts.length;
  store.accounts = store.accounts.filter((a) => a.id !== id);
  if (store.accounts.length === before) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  persistStore(store);
  return res.json({ ok: true });
});

// ─── Designer Smart AI Student Importer (PDF / Pasted Roster -> Review -> Bulk Create) ───
app.post(
  '/api/designer/students/parse-pdf',
  requireAuth(['designer']),
  aiRateLimit,
  (req, res, next) => {
    upload.single('pdf')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'ملف PDF غير صالح.' });
      }
      next();
    });
  },
  async (req: AuthedRequest, res: Response) => {
    try {
      const rosterText = String(req.body.rosterText || '').trim().slice(0, 60000);
      const defaultSection = toAsciiDigits(String(req.body.defaultSection || '').trim()).replace(/\s+/g, ' ').slice(0, 40);
      const defaultProgram = normalizeProgram(req.body.defaultProgram);
      const defaultGroup = String(req.body.defaultGroup || '').trim().slice(0, 80);
      const file = req.file;

      if (!file && rosterText.length < 10) {
        return res.status(400).json({
          error: 'يرجى رفع ملف PDF يحتوي على بيانات الطلبة أو لصق قائمة الطلبة.',
        });
      }
      if (file && !isPdfBuffer(file.buffer)) {
        return res.status(400).json({ error: 'الملف المرفوع ليس ملف PDF صحيحاً.' });
      }

      const ai = getGeminiClient();
      const systemInstruction = `You are a precise university registrar data extractor.
Extract every student record found in the attached PDF document or text list.
STRICT RULES:
- Extract ONLY real students present in the source; never invent or fabricate entries.
- "code": the student's university ID / code (convert Arabic-Indic digits ٠١٢٣٤٥٦٧٨٩ to ASCII 0-9, remove spaces inside digits).
- "fullName": the student's full name preserved accurately in its original language (Arabic or English).
- "section": the student's section number or label if listed (e.g. "11", "A", "أ"). Strip prefixes like "سيكشن" / "سكشن" / "Section" and convert Arabic-Indic digits to 0-9. Leave empty "" if absent.
- "academicGroup": program, year, or group if listed (e.g. "الفرقة الثالثة - AI"). Leave empty "" if absent.
- "email": email address if listed. Leave empty "" if absent.
- Do not skip rows across multi-page tables.
- "notes": one short sentence in Arabic summarizing how many students were found or any unclear/missing fields.`;

      const promptText = `Extract all students as structured JSON.${defaultSection ? `\nDefault section (only if a student row has no section listed): ${defaultSection}` : ''}${defaultGroup ? `\nDefault academic group (only if a row has no group listed): ${defaultGroup}` : ''}${rosterText ? `\n\nSupplemental student list text:\n${rosterText}` : ''}`;

      const inputContent = file
        ? [
            { type: 'document' as const, mime_type: 'application/pdf', data: file.buffer.toString('base64') },
            { type: 'text' as const, text: promptText },
          ]
        : promptText;

      const interaction = await createResilientInteraction(
        ai,
        {
          input: inputContent,
          system_instruction: systemInstruction,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                notes: { type: 'string' },
                students: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      code: { type: 'string' },
                      fullName: { type: 'string' },
                      section: { type: 'string' },
                      academicGroup: { type: 'string' },
                      email: { type: 'string' },
                    },
                    required: ['code', 'fullName'],
                  },
                },
              },
              required: ['students'],
            },
          },
        },
        'gemini-3.5-flash-lite',
      );

      const parsed = parseJsonSafe<{
        notes?: string;
        students?: Array<{
          code?: unknown;
          fullName?: unknown;
          section?: unknown;
          academicGroup?: unknown;
          email?: unknown;
        }>;
      }>(interaction.output_text);

      const store = loadStore();
      const existingStudentCodes = new Set(
        store.accounts.filter((a) => a.role === 'student').map((a) => a.normalizedCode),
      );
      const seenInFile = new Set<string>();

      const students = (Array.isArray(parsed.students) ? parsed.students : [])
        .map((row) => {
          const code = toAsciiDigits(String(row.code ?? '').trim()).replace(/\s+/g, '').slice(0, 40);
          const fullName = String(row.fullName ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
          const rawSection = toAsciiDigits(String(row.section ?? '').trim())
            .replace(/^(سيكشن|سكشن|section|sec)\s*[-:#]?\s*/i, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 40);
          const section = rawSection || defaultSection;
          const rawGroup = String(row.academicGroup ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
          const inferredProgram = normalizeProgram(rawGroup) || defaultProgram;
          const academicGroup = rawGroup || defaultGroup || (inferredProgram ? PROGRAM_LABELS[inferredProgram].ar : '');
          const email = String(row.email ?? '').trim().slice(0, 160);
          if (!code || fullName.length < 2) return null;
          const norm = normalizeCode(code);
          if (seenInFile.has(norm)) return null;
          seenInFile.add(norm);
          return {
            code,
            fullName,
            program: inferredProgram,
            section,
            academicGroup,
            email,
            alreadyExists: existingStudentCodes.has(norm),
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null)
        .slice(0, 300);

      if (students.length === 0) {
        return res.status(422).json({
          error: 'لم يتم العثور على بيانات طلبة صالحة داخل الملف. تأكد أن الملف يحتوي على الاسم والكود بوضوح.',
        });
      }

      return res.json({
        students,
        notes: String(parsed.notes || '').trim().slice(0, 500),
        sourceFileName: file ? file.originalname.slice(0, 200) : 'Pasted Roster',
        totalFound: students.length,
      });
    } catch (error) {
      const formatted = formatAiError(error);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  },
);

app.post('/api/designer/students/bulk-import', requireAuth(['designer']), (req: AuthedRequest, res: Response) => {
  const incoming = Array.isArray(req.body?.students) ? req.body.students.slice(0, 300) : [];
  if (incoming.length === 0) {
    return res.status(400).json({ error: 'لا توجد صفوف طلبة للاستيراد.' });
  }

  const store = loadStore();
  const existingCodes = new Set(
    store.accounts.filter((a) => a.role === 'student').map((a) => a.normalizedCode),
  );

  const created: Array<{ code: string; fullName: string; section: string }> = [];
  const skipped: Array<{ code: string; fullName: string; reason: string }> = [];
  const invalid: Array<{ code: string; fullName: string; reason: string }> = [];
  const now = new Date().toISOString();

  for (const raw of incoming) {
    const code = toAsciiDigits(String(raw?.code ?? '').trim()).replace(/\s+/g, '').slice(0, 40);
    const fullName = String(raw?.fullName ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const section = toAsciiDigits(String(raw?.section ?? '').trim())
      .replace(/^(سيكشن|سكشن|section|sec)\s*[-:#]?\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    const academicGroup = String(raw?.academicGroup ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const program = normalizeProgram(raw?.program) || normalizeProgram(academicGroup);
    const email = String(raw?.email ?? '').trim().slice(0, 160);

    if (code.length < 1 || fullName.length < 2) {
      invalid.push({ code, fullName, reason: 'الكود أو الاسم ناقص.' });
      continue;
    }
    if (!program) {
      invalid.push({ code, fullName, reason: 'البرنامج الدراسي مطلوب لكل طالب.' });
      continue;
    }
    if (section.length < 1) {
      invalid.push({ code, fullName, reason: 'السيكشن مطلوب لكل طالب.' });
      continue;
    }

    const norm = normalizeCode(code);
    if (existingCodes.has(norm)) {
      skipped.push({ code, fullName, reason: 'الكود مسجل مسبقاً.' });
      continue;
    }

    // Initial password equals the student code, and mustChangePassword forces update on first login
    const { salt, hash } = hashPassword(code);
    store.accounts.unshift({
      id: makeId('stu'),
      role: 'student',
      code,
      normalizedCode: norm,
      fullName,
      academicGroup: academicGroup || PROGRAM_LABELS[program].ar,
      program,
      section,
      email,
      department: '',
      passwordSalt: salt,
      passwordHash: hash,
      mustChangePassword: true,
      createdAt: now,
      updatedAt: now,
    });
    existingCodes.add(norm);
    created.push({ code, fullName, section });
  }

  if (created.length > 0) {
    persistStore(store);
  }

  return res.status(created.length > 0 ? 201 : 200).json({
    createdCount: created.length,
    skippedCount: skipped.length,
    invalidCount: invalid.length,
    created,
    skipped,
    invalid,
  });
});

// ─── Distinct Student Sections (grouped by college program) ───
app.get('/api/sections', requireAuth(['ta', 'designer']), (_req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const byNorm = new Map<string, string>();
  const byProgram: Record<ProgramId, Map<string, string>> = {
    ai: new Map<string, string>(),
    cybersecurity: new Map<string, string>(),
  };

  for (const acc of store.accounts) {
    if (acc.role !== 'student') continue;
    const raw = String(acc.section || '').trim();
    if (!raw) continue;
    const norm = normalizeSection(raw);
    if (!norm) continue;
    if (!byNorm.has(norm)) byNorm.set(norm, raw);
    const prog = resolveAccountProgram(acc);
    if (prog && !byProgram[prog].has(norm)) {
      byProgram[prog].set(norm, raw);
    }
  }

  const sortFn = (a: string, b: string) => a.localeCompare(b, 'ar', { numeric: true, sensitivity: 'base' });
  return res.json({
    sections: Array.from(byNorm.values()).sort(sortFn),
    sectionsByProgram: {
      ai: Array.from(byProgram.ai.values()).sort(sortFn),
      cybersecurity: Array.from(byProgram.cybersecurity.values()).sort(sortFn),
    },
  });
});

// ─── Exams & Questions Routes ───
app.get('/api/exams', requireAuth(), (req: AuthedRequest, res: Response) => {
  const isStaff = req.session!.role === 'ta' || req.session!.role === 'designer';
  const store = loadStore();
  const exams = store.exams.filter((e) =>
    isStaff ? true : e.status === 'published' && isStudentEligibleForExam(e, req.session!.sub),
  );
  return res.json({ exams });
});

app.get('/api/exams/:examId/questions', requireAuth(), (req: AuthedRequest, res: Response) => {
  const examId = String(req.params.examId || '');
  const isStaff = req.session!.role === 'ta' || req.session!.role === 'designer';
  const store = loadStore();
  const exam = store.exams.find((e) => e.id === examId);
  if (!exam) return res.status(404).json({ error: 'Exam not found.' });
  if (!isStaff && exam.status !== 'published') {
    return res.status(403).json({ error: 'This exam is not published yet.' });
  }
  const isReviewModeCheck = req.query.review === '1';
  const hasPriorAttempt = !isStaff && store.attempts.some((a) => a.examId === examId && a.userId === req.session!.sub);
  if (!isStaff && !isStudentEligibleForExam(exam, req.session!.sub) && !(isReviewModeCheck && hasPriorAttempt)) {
    return res.status(403).json({ error: 'هذا الاختبار مخصص لبرنامج أو سكاشن أخرى غير برنامجك وسيكشنك.' });
  }

  // Enforce initial password change before allowing a student to enter an exam
  const isReviewMode = req.query.review === '1';
  if (!isStaff && !isReviewMode) {
    const liveAccount = getStoreIndexes().accountsById.get(req.session!.sub);
    if (liveAccount?.mustChangePassword) {
      return res.status(403).json({
        mustChangePassword: true,
        error: 'يجب تغيير كلمة السر المؤقتة (كودك الجامعي) أولاً من صفحة الملف الشخصي قبل دخول الاختبار.',
      });
    }
    const activeLock = store.examLocks.find(
      (l) => l.examId === examId && l.userId === req.session!.sub && l.status === 'locked',
    );
    if (activeLock) {
      return res.status(403).json({
        locked: true,
        error: 'تم قفل هذا الاختبار لمحاولة مغادرة التطبيق أو الشاشة أثناء الامتحان. لا يمكن الدخول مرة أخرى إلا بعد السماح لك من قِبل المعيد الذي أنشأ الاختبار أو من صفحة المصمم.',
        lock: activeLock,
      });
    }
  }

  const questions = store.questions
    .filter((q) => q.examId === examId)
    .sort((a, b) => a.order - b.order);

  // When a student loads questions before submitting, omit correctIndex & explanation
  // unless they already completed an attempt for this exam (or are viewing reports via /attempts/submit).
  const includeAnswers = req.query.review === '1'
    ? isStaff || store.attempts.some((a) => a.examId === examId && a.userId === req.session!.sub)
    : isStaff;

  if (includeAnswers) {
    return res.json({ questions });
  }

  return res.json({
    questions: questions.map((q) => ({
      id: q.id,
      examId: q.examId,
      order: q.order,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      correctIndex: 0,
      explanation: '',
      topic: q.topic,
      difficulty: q.difficulty,
    })),
  });
});

app.post('/api/exams', requireAuth(['ta', 'designer']), (req: AuthedRequest, res: Response) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 200);
  const courseName = String(body.courseName || '').trim().slice(0, 150);
  const sectionTitle = String(body.sectionTitle || '').trim().slice(0, 150);
  const language: Language = body.language === 'en' ? 'en' : 'ar';
  const difficulty: Difficulty =
    body.difficulty === 'easy' || body.difficulty === 'hard' ? body.difficulty : 'medium';
  const durationMinutes = Math.min(240, Math.max(1, Math.round(Number(body.durationMinutes) || 20)));
  const status = body.status === 'published' ? 'published' : 'draft';
  const rawQuestions = Array.isArray(body.questions) ? body.questions : [];

  if (!title || !courseName || !sectionTitle || rawQuestions.length === 0) {
    return res.status(400).json({ error: 'Exam title, course, section, and at least one question are required.' });
  }

  const now = new Date().toISOString();
  const examId = makeId('exam');
  const cleanQuestions: StoredQuestion[] = rawQuestions
    .slice(0, 100)
    .map((raw: Partial<GeneratedQuestionPayload>, idx: number) => {
      const sanitized = sanitizeQuestion(raw, language, difficulty);
      if (!sanitized) return null;
      return {
        id: `q_${examId.slice(-6)}_${String(idx + 1).padStart(2, '0')}`,
        examId,
        order: idx,
        ...sanitized,
        createdAt: now,
        updatedAt: now,
      };
    })
    .filter((q: StoredQuestion | null): q is StoredQuestion => q !== null);

  if (cleanQuestions.length === 0) {
    return res.status(400).json({ error: 'No valid MCQ or True/False questions provided.' });
  }

  const mcqCount = cleanQuestions.filter((q) => q.type === 'mcq').length;
  const computedRatio = Math.round((mcqCount / cleanQuestions.length) * 100);
  const topics = Array.from(
    new Set([
      ...(Array.isArray(body.topics) ? body.topics.map((t: unknown) => String(t).trim().slice(0, 120)).filter(Boolean) : []),
      ...cleanQuestions.map((q) => q.topic),
    ]),
  ).slice(0, 30);

  const targetProgram = normalizeProgram(body.targetProgram);
  const targetSections = parseSectionList(body.targetSections);

  const exam: StoredExam = {
    id: examId,
    title,
    courseName,
    sectionTitle,
    language,
    difficulty,
    durationMinutes,
    status,
    questionCount: cleanQuestions.length,
    mcqRatio: computedRatio,
    topics,
    targetProgram,
    targetSections,
    sourceFileName: String(body.sourceFileName || '').slice(0, 255),
    sourceSummary: String(body.sourceSummary || '').slice(0, 3000),
    isDemo: false,
    createdBy: req.session!.sub,
    createdAt: now,
    updatedAt: now,
  };

  const store = loadStore();
  store.exams.unshift(exam);
  store.questions.push(...cleanQuestions);
  persistStore(store);

  return res.status(201).json({ exam });
});

app.patch('/api/exams/:examId/status', requireAuth(['ta', 'designer']), (req: AuthedRequest, res: Response) => {
  const examId = String(req.params.examId || '');
  const status = req.body.status === 'published' ? 'published' : 'draft';
  const store = loadStore();
  const idx = store.exams.findIndex((e) => e.id === examId);
  if (idx === -1) return res.status(404).json({ error: 'Exam not found.' });
  store.exams[idx] = { ...store.exams[idx], status, updatedAt: new Date().toISOString() };
  persistStore(store);
  return res.json({ exam: store.exams[idx] });
});

app.delete('/api/exams/:examId', requireAuth(['ta', 'designer']), (req: AuthedRequest, res: Response) => {
  const examId = String(req.params.examId || '');
  const store = loadStore();
  store.exams = store.exams.filter((e) => e.id !== examId);
  store.questions = store.questions.filter((q) => q.examId !== examId);
  store.attempts = store.attempts.filter((a) => a.examId !== examId);
  store.examLocks = store.examLocks.filter((l) => l.examId !== examId);
  persistStore(store);
  return res.json({ ok: true });
});

// ─── Exam Proctoring Locks (Lock on exit/tab-switch, Unlock by TA / Designer) ───
app.get('/api/exams/locks/mine', requireAuth(), (req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const mine = store.examLocks.filter((l) => l.userId === req.session!.sub && l.status === 'locked');
  return res.json({ locks: mine });
});

app.post('/api/exams/:examId/lock', requireAuth(['student']), (req: AuthedRequest, res: Response) => {
  const session = req.session!;
  const examId = String(req.params.examId || '');
  const rawReason = String(req.body?.reason || 'fullscreen_exit');
  const ALLOWED_LOCK_REASONS: readonly LockReason[] = [
    'fullscreen_exit',
    'tab_switch',
    'window_blur',
    'manual_exit',
    'page_exit',
  ];
  const reason: LockReason = ALLOWED_LOCK_REASONS.includes(rawReason as LockReason)
    ? (rawReason as LockReason)
    : 'fullscreen_exit';

  const store = loadStore();
  const exam = store.exams.find((e) => e.id === examId);
  if (!exam) return res.status(404).json({ error: 'Exam not found.' });
  if (!isStudentEligibleForExam(exam, session.sub)) {
    return res.status(403).json({ error: 'هذا الاختبار مخصص لسكاشن أخرى غير سيكشنك.' });
  }

  const existing = store.examLocks.find(
    (l) => l.examId === examId && l.userId === session.sub && l.status === 'locked',
  );
  if (existing) {
    return res.json({ lock: existing });
  }

  const indexes = getStoreIndexes();
  const liveAccount = indexes.accountsById.get(session.sub);
  const creatorAccount = exam.createdBy ? indexes.accountsById.get(exam.createdBy) : undefined;
  const creatorName =
    exam.createdBy === 'designer'
      ? 'المصمم'
      : creatorAccount?.fullName || '';

  const lock: StoredExamLock = {
    id: makeId('lck'),
    examId: exam.id,
    examTitle: exam.title,
    courseName: exam.courseName,
    examCreatedBy: exam.createdBy,
    examCreatorName: creatorName,
    userId: session.sub,
    studentName: liveAccount?.fullName || session.fullName,
    studentCode: liveAccount?.code || session.code,
    studentSection: liveAccount?.section || session.section || '',
    academicGroup: liveAccount?.academicGroup || session.academicGroup,
    reason,
    lockedAt: new Date().toISOString(),
    status: 'locked',
  };

  store.examLocks.unshift(lock);
  persistStore(store);
  return res.status(201).json({ lock });
});

app.get('/api/locks', requireAuth(['ta', 'designer']), (req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const indexes = getStoreIndexes();
  const isDesigner = req.session!.role === 'designer';
  const callerId = req.session!.sub;

  const enriched = store.examLocks
    .filter((lock) => {
      if (isDesigner) return true;
      const exam = indexes.examsById.get(lock.examId);
      const ownerId = exam?.createdBy || lock.examCreatedBy || '';
      return Boolean(ownerId && ownerId === callerId);
    })
    .map((lock) => {
      const exam = indexes.examsById.get(lock.examId);
      const ownerId = exam?.createdBy || lock.examCreatedBy || '';
      const creatorAcc = ownerId ? indexes.accountsById.get(ownerId) : undefined;
      const studentAcc = indexes.accountsById.get(lock.userId);
      return {
        ...lock,
        examCreatedBy: ownerId,
        examCreatorName:
          lock.examCreatorName ||
          (ownerId === 'designer' ? 'المصمم' : creatorAcc?.fullName || ''),
        studentSection: lock.studentSection || studentAcc?.section || '',
      };
    })
    .sort((a, b) => new Date(b.lockedAt).getTime() - new Date(a.lockedAt).getTime());

  const { paginated, page, limit } = parsePaginationParams(req.query);
  if (!paginated) {
    return res.json({
      locks: enriched,
      pagination: { page: 1, limit: enriched.length, total: enriched.length, totalPages: 1 },
    });
  }
  const start = (page - 1) * limit;
  return res.json({
    locks: enriched.slice(start, start + limit),
    pagination: { page, limit, total: enriched.length, totalPages: Math.max(1, Math.ceil(enriched.length / limit)) },
  });
});

app.post('/api/locks/:lockId/unlock', requireAuth(['ta', 'designer']), (req: AuthedRequest, res: Response) => {
  const lockId = String(req.params.lockId || '');
  const store = loadStore();
  const idx = store.examLocks.findIndex((l) => l.id === lockId);
  if (idx === -1) return res.status(404).json({ error: 'Lock record not found.' });

  const lock = store.examLocks[idx];
  const isDesigner = req.session!.role === 'designer';
  const exam = store.exams.find((e) => e.id === lock.examId);
  const ownerId = exam?.createdBy || lock.examCreatedBy || '';

  if (!isDesigner && (!ownerId || ownerId !== req.session!.sub)) {
    return res.status(403).json({
      error: 'فقط المعيد الذي أنشأ هذا الاختبار أو صفحة المصمم يمكنهما السماح للطالب بالدخول مرة أخرى.',
    });
  }

  if (lock.status === 'unlocked') {
    return res.json({ lock });
  }

  const updated: StoredExamLock = {
    ...lock,
    status: 'unlocked',
    unlockedAt: new Date().toISOString(),
    unlockedBy: `${req.session!.fullName} (${isDesigner ? 'المصمم' : 'معيد الاختبار'})`,
  };
  store.examLocks[idx] = updated;
  persistStore(store);
  return res.json({ lock: updated });
});

// ─── Attempts (Server-Side Grading!) ───
app.get('/api/attempts', requireAuth(), (req: AuthedRequest, res: Response) => {
  const isStaff = req.session!.role === 'ta' || req.session!.role === 'designer';
  const store = loadStore();
  const full = store.attempts
    .filter((a) => (isStaff ? true : a.userId === req.session!.sub))
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  const { paginated, page, limit } = parsePaginationParams(req.query);
  if (!paginated) {
    return res.json({ attempts: full, pagination: { page: 1, limit: full.length, total: full.length, totalPages: 1 } });
  }
  const start = (page - 1) * limit;
  return res.json({
    attempts: full.slice(start, start + limit),
    pagination: { page, limit, total: full.length, totalPages: Math.max(1, Math.ceil(full.length / limit)) },
  });
});

app.post('/api/attempts/submit', requireAuth(), (req: AuthedRequest, res: Response) => {
  const session = req.session!;
  const examId = String(req.body.examId || '');
  const selections = req.body.selections && typeof req.body.selections === 'object' ? req.body.selections : {};
  const elapsedSeconds = Math.min(28800, Math.max(1, Math.round(Number(req.body.elapsedSeconds) || 1)));

  const store = loadStore();
  const exam = store.exams.find((e) => e.id === examId);
  if (!exam) return res.status(404).json({ error: 'Exam not found.' });

  const isStaff = session.role === 'ta' || session.role === 'designer';
  if (!isStaff && exam.status !== 'published') {
    return res.status(403).json({ error: 'Exam is not published.' });
  }
  if (!isStaff && !isStudentEligibleForExam(exam, session.sub)) {
    return res.status(403).json({ error: 'هذا الاختبار مخصص لسكاشن أخرى غير سيكشنك.' });
  }
  if (!isStaff) {
    const activeLock = store.examLocks.find(
      (l) => l.examId === examId && l.userId === session.sub && l.status === 'locked',
    );
    if (activeLock) {
      return res.status(403).json({
        locked: true,
        error: 'تم قفل هذا الاختبار ولا يمكن تسليم الإجابات إلا بعد السماح من المعيد الذي أنشأ الاختبار أو من صفحة المصمم.',
      });
    }
  }

  const questions = store.questions
    .filter((q) => q.examId === examId)
    .sort((a, b) => a.order - b.order);
  if (questions.length === 0) {
    return res.status(400).json({ error: 'Exam has no questions.' });
  }

  const answers: StoredAttemptAnswer[] = questions.map((q) => {
    const rawPick = (selections as Record<string, unknown>)[q.id];
    const picked = typeof rawPick === 'number' && Number.isInteger(rawPick) ? rawPick : -1;
    return {
      questionId: q.id,
      prompt: q.prompt,
      topic: q.topic,
      type: q.type,
      selectedIndex: picked,
      correctIndex: q.correctIndex,
      isCorrect: picked === q.correctIndex,
    };
  });

  const correctCount = answers.filter((a) => a.isCorrect).length;
  const score = Math.round((correctCount / answers.length) * 100);

  const topicTotals = new Map<string, { ok: number; total: number }>();
  answers.forEach((a) => {
    const cur = topicTotals.get(a.topic) || { ok: 0, total: 0 };
    cur.total += 1;
    if (a.isCorrect) cur.ok += 1;
    topicTotals.set(a.topic, cur);
  });

  const masteredTopics: string[] = [];
  const reviewTopics: string[] = [];
  topicTotals.forEach((val, topic) => {
    if (val.ok / val.total >= 0.7) masteredTopics.push(topic);
    else reviewTopics.push(topic);
  });

  const attempt: StoredAttempt = {
    id: makeId('att'),
    examId: exam.id,
    examTitle: exam.title,
    courseName: exam.courseName,
    sectionTitle: exam.sectionTitle,
    userId: session.sub,
    studentName: session.fullName,
    universityId: session.code,
    academicGroup: session.academicGroup,
    answers,
    score,
    correctCount,
    totalQuestions: questions.length,
    passed: score >= 60,
    timeSpentSeconds: elapsedSeconds,
    masteredTopics,
    reviewTopics,
    aiFeedback: '',
    isDemo: false,
    submittedAt: new Date().toISOString(),
  };

  store.attempts.unshift(attempt);
  persistStore(store);

  return res.status(201).json({ attempt, questions });
});

app.post('/api/attempts/:attemptId/feedback', requireAuth(), aiRateLimit, async (req: AuthedRequest, res: Response) => {
  try {
    const session = req.session!;
    const attemptId = String(req.params.attemptId || '');
    const language: Language = req.body.language === 'en' ? 'en' : 'ar';

    const store = loadStore();
    const idx = store.attempts.findIndex((a) => a.id === attemptId);
    if (idx === -1) return res.status(404).json({ error: 'Attempt not found.' });

    const attempt = store.attempts[idx];
    const isStaff = session.role === 'ta' || session.role === 'designer';
    if (!isStaff && attempt.userId !== session.sub) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const ai = getGeminiClient();
    const missedPrompts = attempt.answers
      .filter((a) => !a.isCorrect)
      .slice(0, 12)
      .map((a) => `- [${a.topic}] ${a.prompt.slice(0, 220)}`);

    const interaction = await createResilientInteraction(ai, {
      input: `Exam: ${attempt.examTitle}\nScore: ${attempt.score}%\nMastered topics: ${attempt.masteredTopics.join(', ') || 'None'}\nTopics needing review: ${attempt.reviewTopics.join(', ') || 'None'}\nMissed questions:\n${missedPrompts.join('\n') || 'None'}`,
      system_instruction:
        language === 'ar'
          ? 'أنت مستشار أكاديمي جامعي. اكتب تحليلاً تعليمياً موجزاً ومباشراً باللغة العربية الفصحى السلسة (3 إلى 5 جمل قصيرة بدون تنسيق Markdown معقد) يوضح نقاط القوة والمواضيع التي يجب مراجعتها من ملف الـ PDF مع خطوة عملية واحدة للاستعداد للاختبار القادم.'
          : 'You are a university academic advisor. Write a concise, encouraging diagnostic study brief (3 to 5 short sentences, plain text without heavy markdown) highlighting mastered topics, specific gaps to revisit in the section PDF, and one concrete study step.',
      store: false,
      generation_config: { thinking_level: 'low' },
    });

    const feedback = (interaction.output_text || '').trim().slice(0, 2400);
    store.attempts[idx] = { ...attempt, aiFeedback: feedback };
    persistStore(store);

    return res.json({ feedback });
  } catch (error) {
    const formatted = formatAiError(error);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// ─── Sample Seed Data Routes (TA / Designer) ───
app.post('/api/demo/seed', requireAuth(['ta', 'designer']), (req: AuthedRequest, res: Response) => {
  const result = seedSampleExamIntoStore(req.session!.sub);
  return res.status(201).json(result);
});

app.delete('/api/demo/clear', requireAuth(['ta', 'designer']), (_req: AuthedRequest, res: Response) => {
  const store = loadStore();
  const demoExamIds = new Set(store.exams.filter((e) => e.isDemo).map((e) => e.id));
  store.exams = store.exams.filter((e) => !e.isDemo);
  store.questions = store.questions.filter((q) => !demoExamIds.has(q.examId));
  store.attempts = store.attempts.filter((a) => !a.isDemo && !demoExamIds.has(a.examId));
  persistStore(store);
  return res.json({ ok: true });
});

// ─── AI PDF Exam Generation & Regeneration (TA / Designer) ───
app.post(
  '/api/exams/generate-from-pdf',
  requireAuth(['ta', 'designer']),
  aiRateLimit,
  (req, res, next) => {
    upload.single('pdf')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'Invalid PDF upload.' });
      }
      next();
    });
  },
  async (req: AuthedRequest, res: Response) => {
    try {
      const courseName = String(req.body.courseName || '').trim().slice(0, 150);
      const sectionTitle = String(req.body.sectionTitle || '').trim().slice(0, 150);
      const lectureText = String(req.body.lectureText || '').trim().slice(0, 60000);
      const language: Language = req.body.language === 'en' ? 'en' : 'ar';
      const difficulty: Difficulty =
        req.body.difficulty === 'easy' || req.body.difficulty === 'hard' ? req.body.difficulty : 'medium';
      const questionCount = Math.min(30, Math.max(2, Number.parseInt(String(req.body.questionCount || '10'), 10) || 10));
      const mcqRatio = Math.min(100, Math.max(0, Number.parseInt(String(req.body.mcqRatio || '70'), 10) || 70));

      const mcqCount = Math.round((questionCount * mcqRatio) / 100);
      const tfCount = questionCount - mcqCount;

      if (!courseName || !sectionTitle) {
        return res.status(400).json({ error: 'Course name and section title are required.' });
      }

      const file = req.file;
      if (!file && lectureText.length < 40) {
        return res.status(400).json({ error: 'Please upload a PDF file or provide lecture text (at least 40 characters).' });
      }
      if (file && !isPdfBuffer(file.buffer)) {
        return res.status(400).json({ error: 'Uploaded file is not a valid PDF document.' });
      }

      const ai = getGeminiClient();
      const targetLangLabel = language === 'ar' ? 'Arabic (Modern Standard Academic Arabic)' : 'English';
      const systemInstruction = `You are a senior university professor and assessment designer.
Generate an academic exam strictly grounded in the provided lecture/section material.
Output language: ${targetLangLabel}.
STRICT QUESTION TYPE RULES:
- ONLY generate two types: "mcq" and "true_false".
- Every "mcq" question MUST have exactly 4 distinct options and correctIndex in 0..3.
- Every "true_false" question MUST have exactly 2 options: ${language === 'ar' ? '["صحيح", "خطأ"]' : '["True", "False"]'} and correctIndex in 0..1.
- Distribute exactly ${mcqCount} "mcq" and ${tfCount} "true_false" (total ${questionCount}).
- Target difficulty level: ${difficulty}.
- Assign every question a concise "topic" tag (2-4 words).
- Provide a clear 1-2 sentence "explanation" grounded in the lecture content.
- Provide a short academic "summary" (2-4 sentences).`;

      const promptText = `Course: ${courseName}\nSection / Lecture: ${sectionTitle}\nRequested count: ${questionCount} (${mcqCount} MCQ + ${tfCount} True/False)\nDifficulty: ${difficulty}\nGenerate the structured exam JSON now.${lectureText ? `\n\nSupplemental lecture text:\n${lectureText}` : ''}`;

      const inputContent = file
        ? [
            { type: 'document' as const, mime_type: 'application/pdf', data: file.buffer.toString('base64') },
            { type: 'text' as const, text: promptText },
          ]
        : promptText;

      const interaction = await createResilientInteraction(ai, {
        input: inputContent,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              summary: { type: 'string' },
              topics: { type: 'array', items: { type: 'string' } },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string', enum: ['mcq', 'true_false'] },
                    prompt: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                    topic: { type: 'string' },
                    difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                  },
                  required: ['type', 'prompt', 'options', 'correctIndex', 'explanation', 'topic', 'difficulty'],
                },
              },
            },
            required: ['title', 'summary', 'topics', 'questions'],
          },
        },
      });

      const parsed = parseJsonSafe<{
        title?: string;
        summary?: string;
        topics?: string[];
        questions?: Partial<GeneratedQuestionPayload>[];
      }>(interaction.output_text);

      const questions = (parsed.questions || [])
        .map((q) => sanitizeQuestion(q, language, difficulty))
        .filter((q): q is GeneratedQuestionPayload => q !== null)
        .slice(0, 40);

      if (questions.length === 0) {
        return res.status(502).json({ error: 'The AI returned no valid questions from this document.' });
      }

      const derivedTopics = Array.from(
        new Set([
          ...(Array.isArray(parsed.topics) ? parsed.topics.map((t) => String(t).trim().slice(0, 110)).filter(Boolean) : []),
          ...questions.map((q) => q.topic),
        ]),
      ).slice(0, 20);

      return res.json({
        title: String(parsed.title || `${courseName} — ${sectionTitle}`).trim().slice(0, 190),
        summary: String(parsed.summary || '').trim().slice(0, 2800),
        topics: derivedTopics,
        questions,
        sourceFileName: file ? file.originalname.slice(0, 240) : 'Pasted Lecture Notes',
      });
    } catch (error) {
      const formatted = formatAiError(error);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  },
);

app.post('/api/questions/regenerate', requireAuth(['ta', 'designer']), aiRateLimit, async (req: AuthedRequest, res: Response) => {
  try {
    const courseName = String(req.body.courseName || '').trim().slice(0, 150);
    const sectionTitle = String(req.body.sectionTitle || '').trim().slice(0, 150);
    const topic = String(req.body.topic || '').trim().slice(0, 120);
    const currentPrompt = String(req.body.currentPrompt || '').trim().slice(0, 900);
    const sourceSummary = String(req.body.sourceSummary || '').trim().slice(0, 2500);
    const type: QuestionType = req.body.type === 'true_false' ? 'true_false' : 'mcq';
    const difficulty: Difficulty =
      req.body.difficulty === 'easy' || req.body.difficulty === 'hard' ? req.body.difficulty : 'medium';
    const language: Language = req.body.language === 'en' ? 'en' : 'ar';

    const ai = getGeminiClient();
    const targetLangLabel = language === 'ar' ? 'Arabic (Modern Standard Academic Arabic)' : 'English';

    const interaction = await createResilientInteraction(ai, {
      input: `Course: ${courseName}\nSection: ${sectionTitle}\nLecture Summary: ${sourceSummary}\nTopic: ${topic}\nType: ${type}\nDifficulty: ${difficulty}\nReplace this previous question with a brand-new, distinct question on the same topic:\n"${currentPrompt}"`,
      system_instruction: `You are a university professor crafting exam questions in ${targetLangLabel}. Strictly return one ${type === 'mcq' ? 'MCQ with exactly 4 distinct options (correctIndex 0..3)' : `True/False with options ${language === 'ar' ? '["صحيح", "خطأ"]' : '["True", "False"]'} (correctIndex 0..1)`}. Include a clear 1-2 sentence explanation.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: [type] },
            prompt: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            correctIndex: { type: 'integer' },
            explanation: { type: 'string' },
            topic: { type: 'string' },
            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
          },
          required: ['type', 'prompt', 'options', 'correctIndex', 'explanation', 'topic', 'difficulty'],
        },
      },
    });

    const parsed = parseJsonSafe<Partial<GeneratedQuestionPayload>>(interaction.output_text);
    const sanitized = sanitizeQuestion({ ...parsed, type, topic: parsed.topic || topic }, language, difficulty);
    if (!sanitized) {
      return res.status(502).json({ error: 'Could not regenerate a valid question.' });
    }
    return res.json({ question: sanitized });
  } catch (error) {
    const formatted = formatAiError(error);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/analytics/cohort-insights', requireAuth(['ta', 'designer']), aiRateLimit, async (req: AuthedRequest, res: Response) => {
  try {
    const language: Language = req.body.language === 'en' ? 'en' : 'ar';
    const examTitle = String(req.body.examTitle || 'All Exams').trim().slice(0, 200);
    const totalAttempts = Number(req.body.totalAttempts ?? 0);
    const averageScore = Number(req.body.averageScore ?? 0);
    const passRate = Number(req.body.passRate ?? 0);
    const weakTopics = Array.isArray(req.body.weakTopics) ? req.body.weakTopics.slice(0, 10) : [];
    const topMissed = Array.isArray(req.body.topMissed) ? req.body.topMissed.slice(0, 8) : [];

    const ai = getGeminiClient();
    const interaction = await createResilientInteraction(ai, {
      input: `Scope: ${examTitle}\nAttempts: ${totalAttempts}\nClass Average: ${averageScore}%\nPass Rate: ${passRate}%\nWeak Topics: ${JSON.stringify(weakTopics)}\nTop Missed Questions: ${JSON.stringify(topMissed)}`,
      system_instruction:
        language === 'ar'
          ? 'أنت محلل قياس وتقويم أكاديمي لعضو هيئة التدريس. قدم ملخصاً تنفيذياً موجزاً بالعربية (4 إلى 6 أسطر نص واضح بدون نجوم أو تنسيق Markdown ثقيل) يفسر أداء الدفعة، ويحدد الفجوات المفاهيمية الأخطر قبل الميدتيرم أو الفاينل، ويقترح إجراءً تدريسياً مباشراً في المحاضرة القادمة.'
          : 'You are an academic assessment analyst briefing a university professor. Write a crisp executive summary (4 to 6 plain-text lines without heavy markdown) interpreting cohort performance, spotlighting the highest-risk conceptual gaps before midterms/finals, and suggesting one targeted in-lecture review action.',
      store: false,
      generation_config: { thinking_level: 'low' },
    });

    const insight = (interaction.output_text || '').trim().slice(0, 2400);
    return res.json({ insight });
  } catch (error) {
    const formatted = formatAiError(error);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Schedule safe automatic database cleanup (stale unlocked locks & orphans only; every 6h)
  const initialCleanup = setTimeout(() => {
    try {
      runDatabaseCleanup('scheduled');
    } catch (err) {
      console.error('Initial scheduled cleanup failed:', err);
    }
  }, 10_000);
  initialCleanup.unref?.();

  const cleanupInterval = setInterval(() => {
    try {
      runDatabaseCleanup('scheduled');
    } catch (err) {
      console.error('Scheduled cleanup failed:', err);
    }
  }, 6 * 60 * 60_000);
  cleanupInterval.unref?.();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Miqyas server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

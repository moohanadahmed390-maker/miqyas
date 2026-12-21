import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type UserRole = 'student' | 'ta' | 'designer';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuestionType = 'mcq' | 'true_false';
export type Language = 'ar' | 'en';
export type ExamStatus = 'draft' | 'published';
export type ThemeId =
  | 'classic'
  | 'cobalt_emerald'
  | 'teal_coral'
  | 'midnight_gold'
  | 'royal_indigo';

export const VALID_THEME_IDS: readonly ThemeId[] = [
  'classic',
  'cobalt_emerald',
  'teal_coral',
  'midnight_gold',
  'royal_indigo',
];

export type ProgramId = 'ai' | 'cybersecurity';

export const VALID_PROGRAM_IDS: readonly ProgramId[] = ['ai', 'cybersecurity'];

export const PROGRAM_LABELS: Record<ProgramId, { ar: string; en: string }> = {
  ai: {
    ar: 'تكنولوجيا الذكاء الاصطناعي',
    en: 'AI Technology',
  },
  cybersecurity: {
    ar: 'تكنولوجيا الأمن السيبراني',
    en: 'Cybersecurity Technology',
  },
};

export interface StoredAccount {
  id: string;
  role: 'student' | 'ta';
  code: string;
  normalizedCode: string;
  fullName: string;
  academicGroup: string;
  program?: ProgramId | '';
  section?: string;
  email: string;
  department: string;
  passwordSalt: string;
  passwordHash: string;
  mustChangePassword?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAccount {
  id: string;
  role: UserRole;
  code: string;
  fullName: string;
  academicGroup: string;
  program: ProgramId | '';
  section: string;
  email: string;
  department: string;
  mustChangePassword?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredQuestion {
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
  createdAt: string;
  updatedAt: string;
}

export interface StoredExam {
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
  createdAt: string;
  updatedAt: string;
}

export interface StoredAttemptAnswer {
  questionId: string;
  prompt: string;
  topic: string;
  type: QuestionType;
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
}

export interface StoredAttempt {
  id: string;
  examId: string;
  examTitle: string;
  courseName: string;
  sectionTitle: string;
  userId: string;
  studentName: string;
  universityId: string;
  academicGroup: string;
  answers: StoredAttemptAnswer[];
  score: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  timeSpentSeconds: number;
  masteredTopics: string[];
  reviewTopics: string[];
  aiFeedback: string;
  isDemo: boolean;
  submittedAt: string;
}

export type LockReason = 'fullscreen_exit' | 'tab_switch' | 'window_blur' | 'manual_exit' | 'page_exit';

export interface StoredExamLock {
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

export interface CleanupResult {
  ranAt: string;
  trigger: 'scheduled' | 'manual';
  removedUnlockedLocks: number;
  removedOrphanQuestions: number;
  removedOrphanLocks: number;
  removedOldLogs: number;
  preservedAccounts: number;
  preservedExams: number;
  preservedAttempts: number;
}

interface StoreShape {
  designerCredential?: {
    salt: string;
    hash: string;
    claimedAt: string;
  };
  accounts: StoredAccount[];
  exams: StoredExam[];
  questions: StoredQuestion[];
  attempts: StoredAttempt[];
  examLocks: StoredExamLock[];
  siteTheme?: ThemeId;
  cleanupLogs?: CleanupResult[];
}

export interface SessionPayload {
  sub: string;
  role: UserRole;
  code: string;
  fullName: string;
  academicGroup: string;
  program?: ProgramId | '';
  section?: string;
  email: string;
  mustChangePassword?: boolean;
  iat: number;
  exp: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration.');
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function emptyStore(): StoreShape {
  return {
    accounts: [],
    exams: [],
    questions: [],
    attempts: [],
    examLocks: [],
    siteTheme: 'classic',
    cleanupLogs: [],
  };
}

let cachedStore: StoreShape | null = null;

// Fast O(1) in-memory indexes rebuilt automatically whenever the store loads or saves
export interface StoreIndexes {
  accountsById: Map<string, StoredAccount>;
  examsById: Map<string, StoredExam>;
  questionsByExamId: Map<string, StoredQuestion[]>;
  activeLocksByUserExam: Map<string, StoredExamLock>;
}

let storeIndexes: StoreIndexes = {
  accountsById: new Map(),
  examsById: new Map(),
  questionsByExamId: new Map(),
  activeLocksByUserExam: new Map(),
};

function rebuildIndexes(store: StoreShape): void {
  const accountsById = new Map<string, StoredAccount>();
  for (const acc of store.accounts) accountsById.set(acc.id, acc);

  const examsById = new Map<string, StoredExam>();
  for (const ex of store.exams) examsById.set(ex.id, ex);

  const questionsByExamId = new Map<string, StoredQuestion[]>();
  for (const q of store.questions) {
    const arr = questionsByExamId.get(q.examId) || [];
    arr.push(q);
    questionsByExamId.set(q.examId, arr);
  }
  questionsByExamId.forEach((arr) => arr.sort((a, b) => a.order - b.order));

  const activeLocksByUserExam = new Map<string, StoredExamLock>();
  for (const lock of store.examLocks) {
    if (lock.status === 'locked') {
      activeLocksByUserExam.set(`${lock.userId}::${lock.examId}`, lock);
    }
  }

  storeIndexes = { accountsById, examsById, questionsByExamId, activeLocksByUserExam };
}

export function getStoreIndexes(): StoreIndexes {
  loadStore();
  return storeIndexes;
}

export function loadStore(): StoreShape {
  if (cachedStore) return cachedStore;
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    cachedStore = emptyStore();
    persistStore(cachedStore);
    return cachedStore;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    cachedStore = {
      designerCredential: parsed.designerCredential,
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      examLocks: Array.isArray(parsed.examLocks) ? parsed.examLocks : [],
      siteTheme:
        parsed.siteTheme && VALID_THEME_IDS.includes(parsed.siteTheme)
          ? parsed.siteTheme
          : 'classic',
      cleanupLogs: Array.isArray(parsed.cleanupLogs) ? parsed.cleanupLogs.slice(0, 50) : [],
    };
  } catch {
    cachedStore = emptyStore();
  }
  rebuildIndexes(cachedStore);
  return cachedStore;
}

export function persistStore(store: StoreShape): void {
  ensureDataDir();
  const tmpPath = path.resolve(DATA_DIR, `store.${process.pid}.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp store path.');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
  cachedStore = store;
  rebuildIndexes(store);
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

export function normalizeCode(code: string): string {
  return String(code || '').trim().toLowerCase();
}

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

export function resolveAccountProgram(account: { program?: unknown; academicGroup?: unknown } | undefined | null): ProgramId | '' {
  if (!account) return '';
  return normalizeProgram(account.program) || normalizeProgram(account.academicGroup);
}

export function normalizeSection(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^(سيكشن|سكشن|section|sec)\s*[-:#]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function parseSectionList(input: unknown): string[] {
  const rawList: string[] = Array.isArray(input)
    ? input.map((v) => String(v ?? ''))
    : typeof input === 'string'
      ? input.split(/[,،;؛\n]+/)
      : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    const cleaned = item.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!cleaned) continue;
    const norm = normalizeSection(cleaned);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    result.push(cleaned);
    if (result.length >= 30) break;
  }
  return result;
}

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  if (!password || !salt || !expectedHash) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function toPublicAccount(account: StoredAccount): PublicAccount {
  return {
    id: account.id,
    role: account.role,
    code: account.code,
    fullName: account.fullName,
    academicGroup: account.academicGroup,
    program: resolveAccountProgram(account),
    section: account.section || '',
    email: account.email,
    department: account.department,
    mustChangePassword: Boolean(account.mustChangePassword),
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

export function getDesignerAuthStatus(): { mode: 'env' | 'claimed' | 'unclaimed' } {
  const envPass = (process.env.DESIGNER_PASSCODE || '').trim();
  if (envPass.length > 0) return { mode: 'env' };
  const store = loadStore();
  if (store.designerCredential?.hash && store.designerCredential?.salt) {
    return { mode: 'claimed' };
  }
  return { mode: 'unclaimed' };
}

export function verifyDesignerPasscode(passcode: string): boolean {
  const candidate = String(passcode || '');
  if (!candidate) return false;
  const envPass = (process.env.DESIGNER_PASSCODE || '').trim();
  if (envPass.length > 0) {
    return safeCompareStrings(candidate, envPass);
  }
  const store = loadStore();
  if (!store.designerCredential) return false;
  return verifyPassword(candidate, store.designerCredential.salt, store.designerCredential.hash);
}

export function claimDesignerPasscode(passcode: string): void {
  const store = loadStore();
  const status = getDesignerAuthStatus();
  if (status.mode !== 'unclaimed') {
    throw new Error('Designer passcode is already configured.');
  }
  const { salt, hash } = hashPassword(passcode);
  store.designerCredential = {
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  };
  persistStore(store);
}

export function createSessionToken(payload: Omit<SessionPayload, 'iat' | 'exp'>): string {
  const now = Date.now();
  const full: SessionPayload = {
    ...payload,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!safeCompareStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function seedSampleExamIntoStore(creatorId: string): { examId: string; attemptCount: number } {
  const store = loadStore();
  const now = new Date().toISOString();
  const examId = makeId('exam');

  const sampleQuestions: Array<{
    type: QuestionType;
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    topic: string;
    difficulty: Difficulty;
  }> = [
    {
      type: 'mcq',
      prompt: 'ما هو التعقيد الزمني لعملية البحث الثنائي (Binary Search) في مصفوفة مرتبة تحتوي على n عنصر؟',
      options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(1)'],
      correctIndex: 0,
      explanation: 'في كل خطوة يتم تقسيم نطاق البحث إلى النصف، لذلك ينخفض عدد العناصر المتبقية بشكل لوغاريتمي O(log n).',
      topic: 'تحليل التعقيد الزمني',
      difficulty: 'easy',
    },
    {
      type: 'mcq',
      prompt: 'أي بنية بيانات تعمل وفق مبدأ الداخل أولاً يخرج أولاً (FIFO)؟',
      options: ['المكدس (Stack)', 'الطابور (Queue)', 'شجرة البحث الثنائية (BST)', 'جدول التجزئة (Hash Table)'],
      correctIndex: 1,
      explanation: 'الطابور (Queue) يُضيف العناصر في النهاية ويحذفها من البداية وفق مبدأ First In, First Out.',
      topic: 'المكدس والطابور',
      difficulty: 'easy',
    },
    {
      type: 'mcq',
      prompt: 'ما أسوأ تعقيد زمني للبحث داخل شجرة بحث ثنائية غير متوازنة (Unbalanced BST)؟',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
      correctIndex: 2,
      explanation: 'عند إدخال العناصر بترتيب تصاعدي أو تنازلي تتحول الشجرة إلى قائمة متصلة بطول n فيصبح البحث O(n).',
      topic: 'الأشجار المتوازنة',
      difficulty: 'medium',
    },
    {
      type: 'mcq',
      prompt: 'عند حدوث تصادم في جدول تجزئة (Hash Collision)، أي تقنية تستخدم قائمة متصلة داخل كل خانة لتخزين القيم المتصادمة؟',
      options: ['العنونة المفتوحة (Open Addressing)', 'التسلسل المنفصل (Separate Chaining)', 'الاستقصاء الخطي (Linear Probing)', 'الفرز السريع (Quick Sort)'],
      correctIndex: 1,
      explanation: 'التسلسل المنفصل (Separate Chaining) يربط العناصر التي لها نفس قيمة التجزئة ضمن قائمة متصلة في نفس الفهرس.',
      topic: 'جداول التجزئة',
      difficulty: 'medium',
    },
    {
      type: 'mcq',
      prompt: 'أي ترتيب اجتياز (Traversal) لشجرة البحث الثنائية يطبع القيم بترتيب تصاعدي؟',
      options: ['الاجتياز القبلي (Pre-order)', 'الاجتياز البيني (In-order)', 'الاجتياز البعدي (Post-order)', 'الاجتياز بالمستويات (Level-order)'],
      correctIndex: 1,
      explanation: 'الاجتياز البيني يزور الفرع الأيسر ثم الجذر ثم الفرع الأيمن، وهو ما يُرتب مفاتيح BST تصاعدياً.',
      topic: 'الأشجار المتوازنة',
      difficulty: 'medium',
    },
    {
      type: 'mcq',
      prompt: 'ما التعقيد الزمني لأسوأ حالة في خوارزمية الدمج (Merge Sort)؟',
      options: ['O(n²)', 'O(n log n)', 'O(n)', 'O(log n)'],
      correctIndex: 1,
      explanation: 'تقسم Merge Sort المصفوفة دائماً إلى نصفين متساويين وتدمجهما في زمن خطي، فتحافظ على O(n log n) في جميع الحالات.',
      topic: 'خوارزميات الفرز',
      difficulty: 'hard',
    },
    {
      type: 'mcq',
      prompt: 'ما هو شرط التوازن الأساسي في شجرة AVL عند كل عقدة؟',
      options: [
        'الفرق المطلق بين ارتفاع الفرع الأيمن والأيسر لا يتجاوز 1',
        'عدد العقد في الفرع الأيسر يساوي ضعف الفرع الأيمن',
        'كل ورقة يجب أن تحتوي على مؤشر للأعلى',
        'ارتفاع الشجرة يجب أن يكون عدداً زوجياً دائماً',
      ],
      correctIndex: 0,
      explanation: 'تُعرّف شجرة AVL بأن معامل التوازن لكل عقدة يقع ضمن {-1, 0, +1}.',
      topic: 'الأشجار المتوازنة',
      difficulty: 'hard',
    },
    {
      type: 'true_false',
      prompt: 'يمكن تطبيق خوارزمية البحث الثنائي بنجاح على مصفوفة غير مرتبة دون أي معالجة مسبقة.',
      options: ['صحيح', 'خطأ'],
      correctIndex: 1,
      explanation: 'يشترط البحث الثنائي أن تكون البيانات مرتبة مسبقاً ليتمكن من استبعاد نصف مجال البحث في كل خطوة.',
      topic: 'تحليل التعقيد الزمني',
      difficulty: 'easy',
    },
    {
      type: 'true_false',
      prompt: 'الوصول إلى عنصر عشوائي عبر الفهرس (Index) في المصفوفة الثابتة يتم بزمن ثابت O(1).',
      options: ['صحيح', 'خطأ'],
      correctIndex: 0,
      explanation: 'لأن عناصر المصفوفة مخزنة بشكل متجاور في الذاكرة، يُحسب عنوان أي عنصر بعملية حسابية واحدة بزمن O(1).',
      topic: 'تحليل التعقيد الزمني',
      difficulty: 'easy',
    },
    {
      type: 'true_false',
      prompt: 'تضمن تقنية الاستقصاء الخطي (Linear Probing) عدم حدوث التكتل الأولي (Primary Clustering) أبداً.',
      options: ['صحيح', 'خطأ'],
      correctIndex: 1,
      explanation: 'بالعكس، يُعد التكتل الأولي (Primary Clustering) العيب الأشهر في الاستقصاء الخطي نتيجة فحص الخانات المتجاورة بالتسلسل.',
      topic: 'جداول التجزئة',
      difficulty: 'hard',
    },
  ];

  const exam: StoredExam = {
    id: examId,
    title: 'هياكل البيانات والخوارزميات — اختبار السكشن الرابع',
    courseName: 'هياكل البيانات (CS204)',
    sectionTitle: 'السكشن ٤: الأشجار المتوازنة وجداول التجزئة',
    language: 'ar',
    difficulty: 'medium',
    durationMinutes: 20,
    status: 'published',
    questionCount: sampleQuestions.length,
    mcqRatio: 70,
    topics: ['تحليل التعقيد الزمني', 'المكدس والطابور', 'الأشجار المتوازنة', 'جداول التجزئة', 'خوارزميات الفرز'],
    targetSections: [],
    sourceFileName: 'CS204_Section04_Trees_Hashing.pdf',
    sourceSummary:
      'يتناول السكشن الرابع مقارنة التعقيد الزمني بين البحث الثنائي وهياكل البيانات الخطية، وشروط التوازن في أشجار AVL، وآليات معالجة التصادم في جداول التجزئة.',
    isDemo: true,
    createdBy: creatorId,
    createdAt: now,
    updatedAt: now,
  };

  store.exams.unshift(exam);

  const createdQuestions: StoredQuestion[] = sampleQuestions.map((q, idx) => ({
    id: `q_${examId.slice(-6)}_${String(idx + 1).padStart(2, '0')}`,
    examId,
    order: idx,
    type: q.type,
    prompt: q.prompt,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    topic: q.topic,
    difficulty: q.difficulty,
    createdAt: now,
    updatedAt: now,
  }));
  store.questions.push(...createdQuestions);

  const sampleStudents = [
    { name: 'أحمد محمود حسن', id: '20261004', group: 'الفرقة الثالثة - سكشن أ', time: 620, missed: [] },
    { name: 'سارة علي إبراهيم', id: '20261011', group: 'الفرقة الثالثة - سكشن أ', time: 710, missed: [6] },
    { name: 'عمر خالد الشريف', id: '20261019', group: 'الفرقة الثالثة - سكشن أ', time: 805, missed: [2, 6, 9] },
    { name: 'مريم يوسف عبدالرحمن', id: '20261025', group: 'الفرقة الثالثة - سكشن أ', time: 590, missed: [9] },
    { name: 'زياد طارق المنصور', id: '20261032', group: 'الفرقة الثالثة - سكشن ب', time: 870, missed: [2, 3, 5, 6, 9] },
    { name: 'نور الهدى محمد', id: '20261040', group: 'الفرقة الثالثة - سكشن ب', time: 650, missed: [6, 9] },
    { name: 'كريم أشرف الدسوقي', id: '20261048', group: 'الفرقة الثالثة - سكشن ب', time: 920, missed: [0, 2, 3, 4, 6, 9] },
    { name: 'ليلى حسن النجار', id: '20261053', group: 'الفرقة الثالثة - سكشن أ', time: 605, missed: [3, 6] },
    { name: 'يوسف عماد فتحي', id: '20261061', group: 'الفرقة الثالثة - سكشن ب', time: 745, missed: [2, 6, 9] },
    { name: 'هبة الله سامي', id: '20261067', group: 'الفرقة الثالثة - سكشن أ', time: 680, missed: [6, 9] },
    { name: 'مصطفى وليد عيسى', id: '20261074', group: 'الفرقة الثالثة - سكشن ب', time: 830, missed: [2, 3, 6, 7, 9] },
    { name: 'رنا أيمن فؤاد', id: '20261082', group: 'الفرقة الثالثة - سكشن أ', time: 615, missed: [5] },
    { name: 'محمود سعيد بدر', id: '20261089', group: 'الفرقة الثالثة - سكشن ب', time: 895, missed: [1, 2, 3, 6, 8, 9] },
    { name: 'آية ناصر العتيبي', id: '20261095', group: 'الفرقة الثالثة - سكشن أ', time: 640, missed: [6] },
  ];

  sampleStudents.forEach((stu, sIdx) => {
    const missedSet = new Set(stu.missed);
    const answers: StoredAttemptAnswer[] = createdQuestions.map((q, idx) => {
      const isCorrect = !missedSet.has(idx);
      const wrongIdx = q.type === 'true_false' ? (q.correctIndex === 0 ? 1 : 0) : (q.correctIndex + 1) % 4;
      return {
        questionId: q.id,
        prompt: q.prompt,
        topic: q.topic,
        type: q.type,
        selectedIndex: isCorrect ? q.correctIndex : wrongIdx,
        correctIndex: q.correctIndex,
        isCorrect,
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

    const submittedAt = new Date(Date.now() - (sampleStudents.length - sIdx) * 3600_000).toISOString();
    store.attempts.unshift({
      id: makeId('att'),
      examId,
      examTitle: exam.title,
      courseName: exam.courseName,
      sectionTitle: exam.sectionTitle,
      userId: `demo_${stu.id}`,
      studentName: stu.name,
      universityId: stu.id,
      academicGroup: stu.group,
      answers,
      score,
      correctCount,
      totalQuestions: answers.length,
      passed: score >= 60,
      timeSpentSeconds: stu.time,
      masteredTopics,
      reviewTopics,
      aiFeedback:
        reviewTopics.length > 0
          ? `أداء جيد في ${masteredTopics.join('، ') || 'الأساسيات'}. يُنصح بمراجعة ${reviewTopics.join('، ')} من ملف السكشن الرابع قبل الاختبار النصفي.`
          : 'أداء متميز وإتقان كامل لجميع مفاهيم السكشن الرابع.',
      isDemo: true,
      submittedAt,
    });
  });

  persistStore(store);
  return { examId, attemptCount: sampleStudents.length };
}

const UNLOCKED_LOCK_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_CLEANUP_LOGS = 50;

export function runDatabaseCleanup(trigger: 'scheduled' | 'manual' = 'scheduled'): CleanupResult {
  const store = loadStore();
  const now = Date.now();
  const cutoffMs = now - UNLOCKED_LOCK_TTL_MS;
  const validExamIds = new Set(store.exams.map((e) => e.id));

  // Only remove stale resolved lock logs & orphaned records.
  // NEVER delete user accounts, exams, attempts, or active exam locks.
  const beforeLocks = store.examLocks.length;
  let removedOrphanLocks = 0;
  let removedUnlockedLocks = 0;
  store.examLocks = store.examLocks.filter((lock) => {
    if (!validExamIds.has(lock.examId)) {
      removedOrphanLocks += 1;
      return false;
    }
    if (lock.status === 'unlocked') {
      const refTime = new Date(lock.unlockedAt || lock.lockedAt).getTime();
      if (!Number.isNaN(refTime) && refTime < cutoffMs) {
        removedUnlockedLocks += 1;
        return false;
      }
    }
    return true;
  });

  const beforeQuestions = store.questions.length;
  store.questions = store.questions.filter((q) => validExamIds.has(q.examId));
  const removedOrphanQuestions = beforeQuestions - store.questions.length;

  const existingLogs = Array.isArray(store.cleanupLogs) ? store.cleanupLogs : [];
  const removedOldLogs = Math.max(0, existingLogs.length - (MAX_CLEANUP_LOGS - 1));

  const result: CleanupResult = {
    ranAt: new Date(now).toISOString(),
    trigger,
    removedUnlockedLocks,
    removedOrphanQuestions,
    removedOrphanLocks,
    removedOldLogs,
    preservedAccounts: store.accounts.length,
    preservedExams: store.exams.length,
    preservedAttempts: store.attempts.length,
  };

  store.cleanupLogs = [result, ...existingLogs].slice(0, MAX_CLEANUP_LOGS);

  if (
    trigger === 'manual' ||
    beforeLocks !== store.examLocks.length ||
    removedOrphanQuestions > 0 ||
    removedOldLogs > 0 ||
    existingLogs.length === 0
  ) {
    persistStore(store);
  }
  return result;
}

export function getStoreStats() {
  const store = loadStore();
  const now = Date.now();
  const cutoffMs = now - UNLOCKED_LOCK_TTL_MS;
  const activeLocks = store.examLocks.filter((l) => l.status === 'locked').length;
  const staleUnlockedLocks = store.examLocks.filter((l) => {
    if (l.status !== 'unlocked') return false;
    const refTime = new Date(l.unlockedAt || l.lockedAt).getTime();
    return !Number.isNaN(refTime) && refTime < cutoffMs;
  }).length;
  const validExamIds = new Set(store.exams.map((e) => e.id));
  const orphanQuestions = store.questions.filter((q) => !validExamIds.has(q.examId)).length;
  const logs = Array.isArray(store.cleanupLogs) ? store.cleanupLogs : [];

  return {
    accounts: store.accounts.length,
    exams: store.exams.length,
    questions: store.questions.length,
    attempts: store.attempts.length,
    activeLocks,
    staleUnlockedLocks,
    orphanQuestions,
    lastCleanup: logs[0] || null,
    retentionDays: 30,
  };
}

export function createSafeBackupSnapshot() {
  const store = loadStore();
  // Exclude password hashes, salts, and designer credential secrets from export
  return {
    exportedAt: new Date().toISOString(),
    app: 'Miqyas',
    schemaVersion: 1,
    siteTheme: store.siteTheme || 'classic',
    accounts: store.accounts.map(toPublicAccount),
    exams: store.exams,
    questions: store.questions,
    attempts: store.attempts,
    examLocks: store.examLocks,
  };
}

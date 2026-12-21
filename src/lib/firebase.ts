import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  orderBy,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIELD_LIMITS,
  type Attempt,
  type DraftQuestion,
  type Exam,
  type Question,
  type UserProfile,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

export async function checkIsAdmin(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (!emailVerified) return false;
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    // Non-admin denial or offline read safely returns false
    void path;
    return false;
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(
  uid: string,
  payload: { fullName: string; universityId: string; academicGroup: string; email: string },
  isExisting: boolean,
): Promise<void> {
  const path = `users/${uid}`;
  const clean = {
    uid,
    fullName: payload.fullName.trim().slice(0, FIELD_LIMITS.fullName.max),
    universityId: payload.universityId.trim().slice(0, FIELD_LIMITS.universityId.max),
    academicGroup: payload.academicGroup.trim().slice(0, FIELD_LIMITS.academicGroup.max),
    email: payload.email.trim().slice(0, FIELD_LIMITS.email.max),
  };
  try {
    if (isExisting) {
      await updateDoc(doc(db, 'users', uid), {
        fullName: clean.fullName,
        universityId: clean.universityId,
        academicGroup: clean.academicGroup,
        email: clean.email,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function fetchExams(isAdminView: boolean): Promise<Exam[]> {
  const path = 'exams';
  try {
    const q = isAdminView
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, path), where('status', '==', 'published'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchExamQuestions(examId: string): Promise<Question[]> {
  const path = `exams/${examId}/questions`;
  try {
    const q = query(collection(db, 'exams', examId, 'questions'), orderBy('order', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Question, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveExamWithQuestions(
  examData: Omit<Exam, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
  questions: DraftQuestion[],
  createdByUid: string,
): Promise<string> {
  const examId = makeSafeId('exam');
  const path = `exams/${examId}`;
  try {
    const batch = writeBatch(db);
    const examRef = doc(db, 'exams', examId);
    const cleanTopics = Array.from(new Set(examData.topics.map((t) => t.trim().slice(0, 120)).filter(Boolean))).slice(0, 30);
    const mcqCount = questions.filter((q) => q.type === 'mcq').length;
    const computedRatio = questions.length > 0 ? Math.round((mcqCount / questions.length) * 100) : examData.mcqRatio;

    batch.set(examRef, {
      title: examData.title.trim().slice(0, FIELD_LIMITS.examTitle.max),
      courseName: examData.courseName.trim().slice(0, FIELD_LIMITS.courseName.max),
      sectionTitle: examData.sectionTitle.trim().slice(0, FIELD_LIMITS.sectionTitle.max),
      language: examData.language,
      difficulty: examData.difficulty,
      durationMinutes: Math.min(240, Math.max(1, Math.round(examData.durationMinutes))),
      status: examData.status,
      questionCount: questions.length,
      mcqRatio: computedRatio,
      topics: cleanTopics,
      sourceFileName: examData.sourceFileName.slice(0, FIELD_LIMITS.sourceFileName.max),
      sourceSummary: examData.sourceSummary.slice(0, FIELD_LIMITS.sourceSummary.max),
      isDemo: Boolean(examData.isDemo),
      createdBy: createdByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    questions.slice(0, 100).forEach((q, idx) => {
      const qId = `q_${String(idx + 1).padStart(2, '0')}_${makeSafeId('i').slice(-6)}`;
      const qRef = doc(db, 'exams', examId, 'questions', qId);
      const isTf = q.type === 'true_false';
      const cleanOpts = isTf
        ? q.options.slice(0, 2).map((o) => o.trim().slice(0, FIELD_LIMITS.optionText.max))
        : q.options.slice(0, 4).map((o) => o.trim().slice(0, FIELD_LIMITS.optionText.max));
      const maxCorrectIdx = isTf ? 1 : 3;

      batch.set(qRef, {
        examId,
        order: idx,
        type: q.type,
        prompt: q.prompt.trim().slice(0, FIELD_LIMITS.questionPrompt.max),
        options: cleanOpts,
        correctIndex: Math.min(maxCorrectIdx, Math.max(0, Math.round(q.correctIndex))),
        explanation: q.explanation.trim().slice(0, FIELD_LIMITS.explanation.max) || '—',
        topic: q.topic.trim().slice(0, FIELD_LIMITS.topic.max) || 'General',
        difficulty: q.difficulty,
        createdBy: createdByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return examId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleExamStatus(examId: string, nextStatus: 'draft' | 'published'): Promise<void> {
  const path = `exams/${examId}`;
  try {
    await updateDoc(doc(db, 'exams', examId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeExamWithQuestions(examId: string): Promise<void> {
  const path = `exams/${examId}`;
  try {
    const qSnap = await getDocs(query(collection(db, 'exams', examId, 'questions'), limit(100)));
    const batch = writeBatch(db);
    qSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'exams', examId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createAttempt(payload: Omit<Attempt, 'id' | 'submittedAt'>): Promise<Attempt> {
  const attemptId = makeSafeId('att');
  const path = `attempts/${attemptId}`;
  try {
    const docData = {
      examId: payload.examId,
      examTitle: payload.examTitle.slice(0, 200),
      courseName: payload.courseName.slice(0, 150),
      sectionTitle: payload.sectionTitle.slice(0, 150),
      userId: payload.userId,
      studentName: payload.studentName.slice(0, 120),
      universityId: payload.universityId.slice(0, 40),
      academicGroup: payload.academicGroup.slice(0, 80),
      answers: payload.answers.slice(0, 100),
      score: Math.min(100, Math.max(0, Math.round(payload.score))),
      correctCount: Math.max(0, Math.round(payload.correctCount)),
      totalQuestions: Math.max(1, Math.round(payload.totalQuestions)),
      passed: Boolean(payload.passed),
      timeSpentSeconds: Math.min(28800, Math.max(0, Math.round(payload.timeSpentSeconds))),
      masteredTopics: payload.masteredTopics.slice(0, 30),
      reviewTopics: payload.reviewTopics.slice(0, 30),
      aiFeedback: payload.aiFeedback.slice(0, FIELD_LIMITS.aiFeedback.max),
      isDemo: Boolean(payload.isDemo),
      submittedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'attempts', attemptId), docData);
    return {
      ...payload,
      id: attemptId,
      submittedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAttemptFeedback(attemptId: string, aiFeedback: string): Promise<void> {
  const path = `attempts/${attemptId}`;
  try {
    await updateDoc(doc(db, 'attempts', attemptId), {
      aiFeedback: aiFeedback.slice(0, FIELD_LIMITS.aiFeedback.max),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserAttempts(uid: string): Promise<Attempt[]> {
  const path = 'attempts';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attempt, 'id'>) }));
    return list.sort((a, b) => getMillis(b.submittedAt) - getMillis(a.submittedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAttemptsForAdmin(): Promise<Attempt[]> {
  const path = 'attempts';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attempt, 'id'>) }));
    return list.sort((a, b) => getMillis(b.submittedAt) - getMillis(a.submittedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function clearDemoRecords(): Promise<void> {
  try {
    const demoAttempts = await getDocs(query(collection(db, 'attempts'), where('isDemo', '==', true), limit(100)));
    const demoExams = await getDocs(query(collection(db, 'exams'), where('isDemo', '==', true), limit(20)));
    const batch = writeBatch(db);
    demoAttempts.docs.forEach((d) => batch.delete(d.ref));
    for (const examDoc of demoExams.docs) {
      const qs = await getDocs(query(collection(db, 'exams', examDoc.id, 'questions'), limit(100)));
      qs.docs.forEach((qDoc) => batch.delete(qDoc.ref));
      batch.delete(examDoc.ref);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'demo_cleanup');
  }
}

function getMillis(ts: Attempt['submittedAt']): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && 'seconds' in ts && typeof ts.seconds === 'number') {
    return ts.seconds * 1000;
  }
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') return new Date(ts).getTime() || 0;
  return 0;
}

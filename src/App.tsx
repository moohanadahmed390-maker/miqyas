import { useCallback, useEffect, useState } from 'react';
import { Globe, Eye, CheckCircle2, WifiOff, RefreshCw, AlertCircle } from 'lucide-react';
import {
  changeMyPasswordApi,
  claimDesignerPassword,
  clearSampleDataApi,
  deleteExamApi,
  fetchAllLocksApi,
  fetchAttemptsApi,
  fetchAuthStatus,
  fetchCurrentUser,
  fetchExamQuestionsApi,
  fetchExamsApi,
  fetchMyLocksApi,
  listAccounts,
  lockExamApi,
  loginDesigner,
  loginWithCode,
  logoutSessionApi,
  saveExamApi,
  seedSampleDataApi,
  submitAttemptApi,
  unlockExamLockApi,
  updateExamStatusApi,
  updateSiteThemeApi,
} from './lib/api';
import { DEFAULT_THEME_ID, getThemePreset, isValidThemeId, type ThemeId } from './lib/themes';
import { getTranslations } from './i18n';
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
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { ProfileView } from './components/ProfileView';
import { ExamCatalog } from './components/ExamCatalog';
import { ExamSimulator } from './components/ExamSimulator';
import { AttemptReport } from './components/AttemptReport';
import { AttemptsHistory } from './components/AttemptsHistory';
import { ProfessorStudio } from './components/ProfessorStudio';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { DesignerConsole } from './components/DesignerConsole';
import { LockedExamsPanel } from './components/LockedExamsPanel';

type AppRoute = 'designer' | 'analytics' | 'locks' | 'studio' | 'exams' | 'attempts' | 'profile' | 'report';

function getDefaultRouteForRole(role: UserRole): AppRoute {
  if (role === 'designer') return 'designer';
  if (role === 'ta') return 'analytics';
  return 'exams';
}

function resolveAllowedRoute(rawHash: string, role: UserRole, hasReportAttempt: boolean): AppRoute {
  const cleaned = rawHash.replace(/^#\/?/, '').trim() as AppRoute;
  const allowedByRole: Record<UserRole, AppRoute[]> = {
    designer: ['designer', 'analytics', 'locks', 'studio', 'exams', 'attempts', 'report'],
    ta: ['analytics', 'locks', 'studio', 'exams', 'attempts', 'profile', 'report'],
    student: ['exams', 'attempts', 'profile', 'report'],
  };
  if (!allowedByRole[role].includes(cleaned)) {
    return getDefaultRouteForRole(role);
  }
  if (cleaned === 'report' && !hasReportAttempt) {
    return role === 'student' ? 'attempts' : 'analytics';
  }
  return cleaned;
}

function AppInner() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('miqyas_lang');
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });

  const t = getTranslations(lang);
  const isAr = lang === 'ar';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem('miqyas_lang', lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  const [siteTheme, setSiteTheme] = useState<ThemeId>(() => {
    try {
      const saved = window.localStorage.getItem('miqyas_theme');
      return isValidThemeId(saved) ? saved : DEFAULT_THEME_ID;
    } catch {
      return DEFAULT_THEME_ID;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = siteTheme;
    document.documentElement.classList.toggle('dark', getThemePreset(siteTheme).isDark);
    try {
      window.localStorage.setItem('miqyas_theme', siteTheme);
    } catch {
      // Ignore storage errors
    }
  }, [siteTheme]);

  const [designerMode, setDesignerMode] = useState<'env' | 'claimed' | 'unclaimed'>('env');
  const [statusReady, setStatusReady] = useState(false);
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const [user, setUser] = useState<SessionUser | null>(null);
  const [previewAsStudent, setPreviewAsStudent] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [route, setRoute] = useState<AppRoute>('exams');
  const [exams, setExams] = useState<Exam[]>([]);
  const [examsLoading, setExamsLoading] = useState(false);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [locks, setLocks] = useState<ExamLock[]>([]);
  const [locksLoading, setLocksLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<Question[]>([]);
  const [submittingExam, setSubmittingExam] = useState(false);

  const [reportAttempt, setReportAttempt] = useState<Attempt | null>(null);
  const [reportQuestions, setReportQuestions] = useState<Question[]>([]);
  const [analyticsExamId, setAnalyticsExamId] = useState<string | null>(null);

  const isDesigner = user?.role === 'designer';
  const isStaff = user?.role === 'ta' || user?.role === 'designer';
  const isProfessorMode = isStaff && !previewAsStudent;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 4000);
  }, []);

  const handleChangeTheme = useCallback(async (nextTheme: ThemeId) => {
    const saved = await updateSiteThemeApi(nextTheme);
    setSiteTheme(saved);
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchAuthStatus().catch(() => ({ designerMode: 'claimed' as const, siteTheme: undefined })),
      fetchCurrentUser(),
    ])
      .then(([status, currentUser]) => {
        if (!active) return;
        setDesignerMode(status.designerMode);
        if (isValidThemeId(status.siteTheme)) {
          setSiteTheme(status.siteTheme);
        }
        if (currentUser) {
          const mustReset = currentUser.role === 'student' && Boolean(currentUser.mustChangePassword);
          const restored = mustReset
            ? 'profile'
            : resolveAllowedRoute(window.location.hash, currentUser.role, false);
          setUser(currentUser);
          setRoute(restored);
          if (currentUser.role !== 'student' && restored === 'attempts') {
            setPreviewAsStudent(true);
          }
        }
      })
      .finally(() => {
        if (active) setStatusReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep URL hash synchronized with the active route while signed in
  useEffect(() => {
    if (!statusReady || !user) return;
    const nextHash = `#${route}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }, [statusReady, user, route]);

  // Support browser Back/Forward navigation between views
  useEffect(() => {
    if (!statusReady || !user) return;
    const handleHashChange = () => {
      const next = resolveAllowedRoute(window.location.hash, user.role, Boolean(reportAttempt));
      setRoute(next);
      if (user.role !== 'student' && next === 'attempts') {
        setPreviewAsStudent(true);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [statusReady, user, reportAttempt]);

  const loadAccountsData = useCallback(async () => {
    if (!user || user.role !== 'designer') return;
    setAccountsLoading(true);
    try {
      const list = await listAccounts();
      setAccounts(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed loading accounts');
    } finally {
      setAccountsLoading(false);
    }
  }, [user, showToast]);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    setExamsLoading(true);
    setAttemptsLoading(true);
    setLocksLoading(true);
    setWorkspaceError(null);
    try {
      const staffRole = user.role === 'ta' || user.role === 'designer';
      const [examRows, attemptRows, lockRows] = await Promise.all([
        fetchExamsApi(),
        fetchAttemptsApi(),
        staffRole ? fetchAllLocksApi() : fetchMyLocksApi(),
      ]);
      setExams(examRows);
      setAttempts(attemptRows);
      setLocks(lockRows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : isAr ? 'تعذر الاتصال بالخادم.' : 'Connection error.';
      setWorkspaceError(msg);
    } finally {
      setExamsLoading(false);
      setAttemptsLoading(false);
      setLocksLoading(false);
    }
  }, [user, isAr]);

  useEffect(() => {
    if (user) {
      void loadWorkspaceData();
      if (user.role === 'designer') {
        void loadAccountsData();
      }
    }
  }, [user, loadWorkspaceData, loadAccountsData]);

  async function handleLoginCode(role: 'student' | 'ta', code: string, password: string) {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await loginWithCode(role, code, password);
      setUser(res.user);
      setPreviewAsStudent(false);
      if (res.user.role === 'student' && res.user.mustChangePassword) {
        setRoute('profile');
      } else {
        setRoute(res.user.role === 'ta' ? 'analytics' : 'exams');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : isAr ? 'فشل تسجيل الدخول.' : 'Login failed.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLoginDesigner(passcode: string) {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await loginDesigner(passcode);
      setUser(res.user);
      setPreviewAsStudent(false);
      setRoute('designer');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : isAr ? 'كلمة سر المصمم غير صحيحة.' : 'Invalid passcode.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleClaimDesigner(passcode: string) {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await claimDesignerPassword(passcode);
      setDesignerMode('claimed');
      setUser(res.user);
      setPreviewAsStudent(false);
      setRoute('designer');
      showToast(isAr ? 'تم حفظ كلمة سر المصمم بنجاح.' : 'Designer passcode saved.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await logoutSessionApi();
    setUser(null);
    setPreviewAsStudent(false);
    setExams([]);
    setAttempts([]);
    setAccounts([]);
    setLocks([]);
    setActiveExam(null);
    setActiveQuestions([]);
    setReportAttempt(null);
    setAnalyticsExamId(null);
    setAuthError(null);
    setRoute('exams');
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  async function handleChangePassword(payload: { currentPassword: string; newPassword: string }) {
    const updatedUser = await changeMyPasswordApi(payload);
    const wasForced = Boolean(user?.mustChangePassword);
    if (updatedUser) {
      setUser(updatedUser);
    } else if (user) {
      setUser({ ...user, mustChangePassword: false });
    }
    if (wasForced) {
      setRoute('exams');
      showToast(
        isAr
          ? 'تم تغيير كلمة السر وتأمين حسابك بنجاح! يمكنك الآن الدخول إلى الاختبارات.'
          : 'Password updated! Your account is secured and exams are unlocked.',
      );
    } else {
      showToast(isAr ? 'تم تغيير كلمة السر بنجاح.' : 'Password updated successfully.');
    }
  }

  async function handleStartExam(exam: Exam) {
    // Request fullscreen synchronously inside the user's click gesture for student exams
    if (user?.role === 'student' && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
    try {
      const qs = await fetchExamQuestionsApi(exam.id);
      if (qs.length === 0) {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        showToast(isAr ? 'هذا الاختبار لا يحتوي على أسئلة بعد.' : 'This exam has no questions yet.');
        return;
      }
      setActiveExam(exam);
      setActiveQuestions(qs);
    } catch (err) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      showToast(err instanceof Error ? err.message : 'Unable to load exam questions');
      void loadWorkspaceData();
    }
  }

  const handleLockExam = useCallback(
    async (reason: LockReason) => {
      if (!activeExam || user?.role !== 'student') return;
      try {
        const lock = await lockExamApi(activeExam.id, reason);
        setLocks((prev) => [lock, ...prev.filter((l) => l.id !== lock.id)]);
      } catch (err) {
        console.error('Failed recording exam lock:', err);
      }
    },
    [activeExam, user],
  );

  async function handleUnlockStudent(lockId: string) {
    const updated = await unlockExamLockApi(lockId);
    setLocks((prev) => prev.map((l) => (l.id === lockId ? updated : l)));
    showToast(isAr ? 'تم السماح للطالب بالدخول إلى الامتحان مجدداً.' : 'Student re-entry unlocked.');
  }

  const handleSubmitExam = useCallback(
    async (selections: Record<string, number>, elapsedSeconds: number) => {
      if (!activeExam) return;
      setSubmittingExam(true);
      try {
        const res = await submitAttemptApi({
          examId: activeExam.id,
          selections,
          elapsedSeconds,
        });
        setAttempts((prev) => [res.attempt, ...prev]);
        setReportAttempt(res.attempt);
        setReportQuestions(res.questions);
        setActiveExam(null);
        setActiveQuestions([]);
        setRoute('report');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Submission failed');
      } finally {
        setSubmittingExam(false);
      }
    },
    [activeExam, showToast],
  );

  async function handleOpenReport(attempt: Attempt) {
    setReportAttempt(attempt);
    try {
      const qs = await fetchExamQuestionsApi(attempt.examId, true);
      setReportQuestions(qs);
    } catch {
      setReportQuestions([]);
    }
    setRoute('report');
  }

  async function handleSaveNewExam(payload: {
    title: string;
    courseName: string;
    sectionTitle: string;
    language: Language;
    difficulty: Difficulty;
    durationMinutes: number;
    status: 'draft' | 'published';
    mcqRatio: number;
    topics: string[];
    targetSections: string[];
    sourceFileName: string;
    sourceSummary: string;
    questions: DraftQuestion[];
  }) {
    await saveExamApi(payload);
    await loadWorkspaceData();
    setRoute('exams');
    showToast(payload.status === 'published' ? t.statusPublished : t.statusDraft);
  }

  async function handleTogglePublish(exam: Exam) {
    const next = exam.status === 'published' ? 'draft' : 'published';
    await updateExamStatusApi(exam.id, next);
    await loadWorkspaceData();
  }

  async function handleDeleteExam(exam: Exam) {
    await deleteExamApi(exam.id);
    await loadWorkspaceData();
  }

  async function handleLoadSampleData() {
    setSeeding(true);
    try {
      await seedSampleDataApi();
      await loadWorkspaceData();
      showToast(t.sampleLoaded);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed loading sample data');
    } finally {
      setSeeding(false);
    }
  }

  async function handleClearDemoData() {
    try {
      await clearSampleDataApi();
      await loadWorkspaceData();
      showToast(isAr ? 'تم حذف البيانات التجريبية.' : 'Sample data cleared.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cleanup failed');
    }
  }

  if (!statusReady) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col" aria-busy="true" aria-label={isAr ? 'جارٍ تحميل المنصة' : 'Loading platform'}>
        <div className="h-16 bg-surface border-b border-border-hairline px-6 flex items-center justify-between">
          <div className="h-5 w-24 rounded-md bg-surface-muted animate-pulse" />
          <div className="hidden md:flex items-center gap-6">
            <div className="h-4 w-16 rounded bg-surface-muted animate-pulse" />
            <div className="h-4 w-16 rounded bg-surface-muted animate-pulse" />
            <div className="h-4 w-16 rounded bg-surface-muted animate-pulse" />
          </div>
          <div className="h-8 w-20 rounded-lg bg-surface-muted animate-pulse" />
        </div>
        <main className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="space-y-2">
            <div className="h-7 w-56 rounded-lg bg-surface-muted animate-pulse" />
            <div className="h-4 w-80 max-w-full rounded bg-surface-muted animate-pulse" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="bg-surface border border-border-hairline rounded-xl p-5 space-y-3">
                <div className="h-3 w-20 rounded bg-surface-muted animate-pulse" />
                <div className="h-8 w-16 rounded bg-surface-muted animate-pulse" />
              </div>
            ))}
          </div>
          <div className="bg-surface border border-border-hairline rounded-xl p-6 space-y-4">
            <div className="h-5 w-40 rounded bg-surface-muted animate-pulse" />
            <div className="h-36 w-full rounded-lg bg-surface-muted animate-pulse" />
          </div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingView
        t={t}
        lang={lang}
        designerMode={designerMode}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
        onLoginCode={handleLoginCode}
        onLoginDesigner={handleLoginDesigner}
        onClaimDesigner={handleClaimDesigner}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  if (activeExam && activeQuestions.length > 0) {
    return (
      <ExamSimulator
        t={t}
        lang={lang}
        exam={activeExam}
        questions={activeQuestions}
        submitting={submittingExam}
        enforceProctoring={user.role === 'student'}
        onLockExam={handleLockExam}
        onExit={() => {
          setActiveExam(null);
          setActiveQuestions([]);
          void loadWorkspaceData();
        }}
        onSubmit={handleSubmitExam}
      />
    );
  }

  const activeLocksCount = locks.filter((l) => l.status === 'locked').length;
  const studentLockedExamIds = new Set(
    locks.filter((l) => l.status === 'locked').map((l) => l.examId),
  );

  const forcePasswordChange = user.role === 'student' && Boolean(user.mustChangePassword);
  const effectiveRoute: AppRoute = forcePasswordChange ? 'profile' : route;

  const navItems: { id: AppRoute; label: string }[] = isProfessorMode
    ? [
        ...(isDesigner ? [{ id: 'designer' as const, label: isAr ? 'المصمم والحسابات' : 'Designer' }] : []),
        { id: 'analytics', label: t.navAnalytics },
        {
          id: 'locks',
          label: isAr
            ? activeLocksCount > 0 ? `المغلقة (${activeLocksCount})` : 'الامتحانات المغلقة'
            : activeLocksCount > 0 ? `Locked (${activeLocksCount})` : 'Locked Exams',
        },
        { id: 'studio', label: t.navStudio },
        { id: 'exams', label: t.navExams },
        ...(!isDesigner ? [{ id: 'profile' as const, label: t.navProfile }] : []),
      ]
    : forcePasswordChange
    ? [{ id: 'profile', label: isAr ? 'تغيير كلمة السر' : 'Change Password' }]
    : [
        { id: 'exams', label: t.navExams },
        { id: 'attempts', label: t.navAttempts },
        ...(!isDesigner ? [{ id: 'profile' as const, label: t.navProfile }] : []),
      ];

  const roleLabel =
    user.role === 'designer'
      ? isAr ? 'المصمم' : 'Designer'
      : user.role === 'ta'
      ? isAr ? 'معيد' : 'TA'
      : t.roleStudent;

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Strict 3-zone top bar */}
      <header className="sticky top-0 z-30 bg-[var(--color-header-bg)] border-b border-[var(--color-header-border)] transition-colors">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setRoute(isDesigner && isProfessorMode ? 'designer' : isProfessorMode ? 'analytics' : 'exams')}
            className="text-xl font-bold tracking-tight text-[var(--color-header-text)] whitespace-nowrap shrink-0"
          >
            {t.brand}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = route === item.id || (route === 'report' && item.id === 'attempts');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-[var(--color-header-link-active)] border-[var(--color-header-link-active)] font-semibold'
                      : 'text-[var(--color-header-link)] border-transparent hover:text-[var(--color-header-link-active)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 text-xs font-semibold text-[var(--color-header-btn-text)] bg-[var(--color-header-btn-bg)] hover:bg-[var(--color-header-btn-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {t.signOut}
          </button>
        </div>
      </header>

      {/* Compact workspace toolbar */}
      <div className="border-b border-border-hairline bg-canvas">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <span className="font-semibold text-ink">{user.fullName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-data tabular-nums">{user.code}</span>
            <span aria-hidden="true">·</span>
            <span>{roleLabel}</span>
            {user.role === 'student' && user.section && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-data font-medium text-navy">
                  {isAr ? `سيكشن ${user.section}` : `Sec ${user.section}`}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isStaff && (
              <button
                type="button"
                onClick={() => {
                  setPreviewAsStudent((prev) => {
                    const next = !prev;
                    setRoute(next ? 'exams' : isDesigner ? 'designer' : 'analytics');
                    return next;
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy bg-surface border border-border-strong rounded-lg hover:bg-surface-muted whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{previewAsStudent ? t.exitPreview : t.previewStudent}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary bg-surface border border-border-hairline rounded-lg hover:bg-surface-muted whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.switchLang}</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden px-4 pb-2.5 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                  active ? 'bg-navy text-on-navy' : 'bg-surface text-ink-secondary border border-border-hairline'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8">
        {isOffline && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-ink bg-amber-soft border border-amber-border rounded-xl px-4 py-3">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isAr
                  ? 'انقطع الاتصال بالإنترنت. تحقق من الشبكة ثم أعد المحاولة.'
                  : 'You are currently offline. Check your connection and retry.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-surface border border-amber-border rounded-lg hover:bg-amber-soft"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isAr ? 'إعادة المحاولة' : 'Retry'}</span>
            </button>
          </div>
        )}

        {workspaceError && !isOffline && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-crimson-brand bg-crimson-soft border border-crimson-border rounded-xl px-4 py-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{workspaceError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-surface border border-crimson-border rounded-lg hover:bg-crimson-soft"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isAr ? 'إعادة المحاولة' : 'Retry'}</span>
            </button>
          </div>
        )}

        {toast && (
          <div className="mb-6 flex items-center gap-2 text-sm text-emerald-brand bg-emerald-soft border border-emerald-border rounded-xl px-4 py-3">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{toast}</span>
          </div>
        )}

        {effectiveRoute === 'designer' && isDesigner && isProfessorMode && (
          <DesignerConsole
            lang={lang}
            accounts={accounts}
            loading={accountsLoading}
            locks={locks}
            locksLoading={locksLoading}
            activeTheme={siteTheme}
            onChangeTheme={handleChangeTheme}
            onUnlockLock={handleUnlockStudent}
            onRefreshLocks={loadWorkspaceData}
            onRefresh={loadAccountsData}
          />
        )}

        {effectiveRoute === 'exams' && (
          <ExamCatalog
            t={t}
            lang={lang}
            exams={exams}
            lockedExamIds={studentLockedExamIds}
            loading={examsLoading}
            isProfessorMode={isProfessorMode}
            onStartExam={handleStartExam}
            onViewAnalytics={(exam) => {
              setAnalyticsExamId(exam.id);
              setRoute('analytics');
            }}
            onTogglePublish={handleTogglePublish}
            onDeleteExam={handleDeleteExam}
            onLoadSampleData={handleLoadSampleData}
            seeding={seeding}
            onGoToStudio={() => setRoute('studio')}
          />
        )}

        {effectiveRoute === 'locks' && isProfessorMode && (
          <LockedExamsPanel
            lang={lang}
            locks={locks}
            loading={locksLoading}
            isDesigner={isDesigner}
            onRefresh={loadWorkspaceData}
            onUnlock={handleUnlockStudent}
          />
        )}

        {effectiveRoute === 'attempts' && (
          <AttemptsHistory
            t={t}
            lang={lang}
            theme={siteTheme}
            attempts={attempts}
            loading={attemptsLoading}
            onOpenReport={handleOpenReport}
            onGoToExams={() => setRoute('exams')}
          />
        )}

        {effectiveRoute === 'report' && reportAttempt && (
          <AttemptReport
            t={t}
            lang={lang}
            attempt={reportAttempt}
            questions={reportQuestions}
            onBackToExams={() => setRoute('exams')}
            onViewAttempts={() => setRoute('attempts')}
            onFeedbackUpdated={(id, feedback) => {
              setAttempts((prev) => prev.map((a) => (a.id === id ? { ...a, aiFeedback: feedback } : a)));
              setReportAttempt((prev) => (prev && prev.id === id ? { ...prev, aiFeedback: feedback } : prev));
            }}
          />
        )}

        {effectiveRoute === 'studio' && isProfessorMode && (
          <ProfessorStudio t={t} lang={lang} onSaveExam={handleSaveNewExam} />
        )}

        {effectiveRoute === 'analytics' && isProfessorMode && (
          <AnalyticsDashboard
            t={t}
            lang={lang}
            theme={siteTheme}
            exams={exams}
            attempts={attempts}
            loading={attemptsLoading}
            seeding={seeding}
            initialExamId={analyticsExamId}
            onSelectedExamChange={setAnalyticsExamId}
            onLoadSampleData={handleLoadSampleData}
            onClearDemoData={handleClearDemoData}
          />
        )}

        {effectiveRoute === 'profile' && !isDesigner && (
          <ProfileView
            t={t}
            lang={lang}
            email={user.email}
            isStudent={user.role === 'student'}
            mustChangePassword={forcePasswordChange}
            initialProfile={{
              uid: user.id,
              fullName: user.fullName,
              universityId: user.code,
              academicGroup: user.academicGroup,
              section: user.section || '',
              email: user.email,
            }}
            onChangePassword={handleChangePassword}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}

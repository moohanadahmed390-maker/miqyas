import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Flag, ArrowLeft, ArrowRight, AlertTriangle, Lock, ShieldAlert, Maximize2, LogOut } from 'lucide-react';
import { formatDuration, type Exam, type Language, type LockReason, type Question } from '../types';
import { lockExamKeepalive } from '../lib/api';
import type { Translations } from '../i18n';

interface ExamSimulatorProps {
  t: Translations;
  lang: Language;
  exam: Exam;
  questions: Question[];
  submitting: boolean;
  enforceProctoring: boolean;
  onLockExam: (reason: LockReason) => Promise<void>;
  onExit: () => void;
  onSubmit: (selections: Record<string, number>, elapsedSeconds: number) => Promise<void>;
}

const REASON_LABELS: Record<LockReason, { ar: string; en: string }> = {
  fullscreen_exit: {
    ar: 'محاولة الخروج من وضع الشاشة الكاملة',
    en: 'Exited fullscreen mode',
  },
  tab_switch: {
    ar: 'مغادرة صفحة الاختبار أو تبديل التبويب',
    en: 'Switched tab or hid browser window',
  },
  window_blur: {
    ar: 'الخروج من نافذة المتصفح إلى تطبيق آخر',
    en: 'Left the exam window / lost focus',
  },
  manual_exit: {
    ar: 'محاولة الخروج اليدوي من الاختبار',
    en: 'Attempted manual exit during exam',
  },
  page_exit: {
    ar: 'إغلاق الصفحة أو تحديثها أو مغادرة التطبيق أثناء الاختبار',
    en: 'Closed, reloaded, or left the app during exam',
  },
};

export function ExamSimulator({
  t,
  lang,
  exam,
  questions,
  submitting,
  enforceProctoring,
  onLockExam,
  onExit,
  onSubmit,
}: ExamSimulatorProps) {
  const isAr = lang === 'ar';
  const totalSeconds = Math.max(60, exam.durationMinutes * 60);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(totalSeconds);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(document.fullscreenElement));
  const [fullscreenBlocked, setFullscreenBlocked] = useState(false);
  const [lockedReason, setLockedReason] = useState<LockReason | null>(null);
  const [lockingInProgress, setLockingInProgress] = useState(false);

  const submittedRef = useRef(false);
  const lockedRef = useRef(false);
  const enteredFullscreenOnceRef = useRef(Boolean(document.fullscreenElement));
  const blurTimerRef = useRef<number | null>(null);
  const selectionsRef = useRef(selections);
  selectionsRef.current = selections;

  const triggerLock = useCallback(
    async (reason: LockReason) => {
      if (!enforceProctoring || submittedRef.current || lockedRef.current) return;
      lockedRef.current = true;
      setLockedReason(reason);
      setConfirmOpen(false);
      setExitConfirmOpen(false);
      setLockingInProgress(true);
      try {
        await onLockExam(reason);
      } finally {
        setLockingInProgress(false);
      }
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    },
    [enforceProctoring, onLockExam],
  );

  const requestEnterFullscreen = useCallback(async () => {
    if (!document.documentElement.requestFullscreen) {
      setFullscreenBlocked(true);
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
      enteredFullscreenOnceRef.current = true;
      setIsFullscreen(true);
      setFullscreenBlocked(false);
    } catch {
      setFullscreenBlocked(true);
    }
  }, []);

  // Attempt fullscreen entry when simulator mounts (works seamlessly when triggered right after Start Exam click)
  useEffect(() => {
    if (!enforceProctoring) return;
    if (!document.fullscreenElement) {
      void requestEnterFullscreen();
    } else {
      enteredFullscreenOnceRef.current = true;
      setIsFullscreen(true);
    }
  }, [enforceProctoring, requestEnterFullscreen]);

  // Countdown timer pauses if exam gets locked
  useEffect(() => {
    if (lockedReason) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!submittedRef.current && !lockedRef.current) {
            submittedRef.current = true;
            if (document.fullscreenElement) {
              void document.exitFullscreen().catch(() => {});
            }
            void onSubmit(selectionsRef.current, totalSeconds);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [onSubmit, totalSeconds, lockedReason]);

  // Strict proctoring listeners for students (tabs, fullscreen, blur, page close/reload, mobile backgrounding, back button)
  useEffect(() => {
    if (!enforceProctoring) return;

    // Push a guard history entry so pressing browser Back traps and locks instead of dodging the exam
    const guardState = { miqyasExamGuard: exam.id };
    try {
      window.history.pushState(guardState, '', window.location.href);
    } catch {
      // Ignore restricted history contexts
    }

    const handleFullscreenChange = () => {
      const nowFull = Boolean(document.fullscreenElement);
      setIsFullscreen(nowFull);
      if (nowFull) {
        enteredFullscreenOnceRef.current = true;
      } else if (enteredFullscreenOnceRef.current && !submittedRef.current && !lockedRef.current) {
        lockExamKeepalive(exam.id, 'fullscreen_exit');
        void triggerLock('fullscreen_exit');
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && !submittedRef.current && !lockedRef.current) {
        lockExamKeepalive(exam.id, 'tab_switch');
        void triggerLock('tab_switch');
      }
    };

    const handlePageHide = () => {
      if (!submittedRef.current && !lockedRef.current) {
        lockedRef.current = true;
        lockExamKeepalive(exam.id, 'page_exit');
      }
    };

    const handlePopState = () => {
      if (!submittedRef.current && !lockedRef.current) {
        lockExamKeepalive(exam.id, 'manual_exit');
        void triggerLock('manual_exit');
      }
    };

    const handleBlur = () => {
      if (submittedRef.current || lockedRef.current) return;
      if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = window.setTimeout(() => {
        if (!document.hasFocus() && !submittedRef.current && !lockedRef.current) {
          lockExamKeepalive(exam.id, 'window_blur');
          void triggerLock('window_blur');
        }
      }, 250);
    };

    const handleFocus = () => {
      if (blurTimerRef.current) {
        window.clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current && !lockedRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    const handleCopyCut = (e: ClipboardEvent) => e.preventDefault();
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        key === 'f12' ||
        key === 'f5' ||
        (e.ctrlKey && ['c', 'v', 'x', 'u', 'p', 's', 't', 'w', 'r', 'n'].includes(key)) ||
        (e.metaKey && ['c', 'v', 'x', 'u', 'p', 's', 't', 'w', 'r', 'n'].includes(key)) ||
        (e.altKey && (key === 'tab' || key === 'arrowleft' || key === 'arrowright'))
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyCut);
    document.addEventListener('cut', handleCopyCut);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyCut);
      document.removeEventListener('cut', handleCopyCut);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [enforceProctoring, exam.id, triggerLock]);

  // Permanent Lockout Screen
  if (lockedReason) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-surface border border-crimson-border rounded-xl p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-full bg-crimson-soft text-crimson-brand flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-ink">
              {isAr ? 'تم إغلاق الامتحان نهائياً' : 'Exam Permanently Locked'}
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {isAr
                ? 'تم رصد محاولة مغادرة التطبيق أو الشاشة أثناء الامتحان، ولذلك أُغلق الاختبار ولا يمكنك الدخول إليه مرة أخرى إلا بعد السماح لك من قِبل المعيد الذي أنشأ الاختبار أو من صفحة المصمم.'
                : 'An attempt to leave the app, tab, or fullscreen mode was detected. Access is locked until the TA who created this exam or the Designer grants re-entry.'}
            </p>
          </div>
          <div className="bg-crimson-soft border border-crimson-border rounded-lg px-4 py-3 text-sm text-crimson-ink font-medium">
            {isAr ? 'السبب: ' : 'Reason: '}
            {REASON_LABELS[lockedReason][lang]}
          </div>
          <p className="text-xs text-ink-muted">{exam.title}</p>
          <button
            type="button"
            disabled={lockingInProgress}
            onClick={onExit}
            className="px-6 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
          >
            {isAr ? 'العودة إلى قائمة الاختبارات' : 'Return to Exams List'}
          </button>
        </div>
      </div>
    );
  }

  // Gate overlay if browser blocked automatic fullscreen for a student
  if (enforceProctoring && !isFullscreen && !enteredFullscreenOnceRef.current && !fullscreenBlocked) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-border-hairline rounded-xl p-8 text-center space-y-5">
          <Maximize2 className="w-10 h-10 text-navy mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-ink">
            {isAr ? 'وضع الشاشة الكاملة مطلوب' : 'Fullscreen Mode Required'}
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            {isAr
              ? 'اضغط للمتابعة في وضع الشاشة الكاملة. يُرجى العلم أن أي محاولة للخروج من الشاشة الكاملة أو تبديل التبويب ستقفل الامتحان نهائياً.'
              : 'Click below to enter fullscreen mode. Exiting fullscreen or switching tabs will lock this exam permanently.'}
          </p>
          <button
            type="button"
            onClick={() => void requestEnterFullscreen()}
            className="w-full py-3 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg"
          >
            {isAr ? 'تفعيل الشاشة الكاملة وبدء الامتحان' : 'Enter Fullscreen & Start Exam'}
          </button>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(selections).length;
  const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;
  const lowTime = remainingSeconds <= 180;
  const isRtl = lang === 'ar';

  function selectOption(questionId: string, optionIndex: number) {
    setSelections((prev) => ({ ...prev, [questionId]: optionIndex }));
  }

  function toggleFlag(questionId: string) {
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  }

  async function handleConfirmSubmit() {
    if (submittedRef.current || lockedRef.current) return;
    submittedRef.current = true;
    setConfirmOpen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    await onSubmit(selections, Math.max(1, totalSeconds - remainingSeconds));
  }

  if (!currentQuestion) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="bg-surface border border-border-hairline rounded-xl p-8 text-center max-w-md w-full">
          <p className="text-sm text-ink-secondary mb-4">{t.noExamsTitle}</p>
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 text-sm font-semibold text-on-navy bg-navy rounded-lg"
          >
            {t.backToExams}
          </button>
        </div>
      </div>
    );
  }

  const chosenIndex = selections[currentQuestion.id];
  const isFlagged = Boolean(flagged[currentQuestion.id]);
  const optionLetters = exam.language === 'ar' ? ['أ', 'ب', 'ج', 'د'] : ['A', 'B', 'C', 'D'];

  return (
    <div className={`min-h-screen bg-canvas text-ink flex flex-col ${enforceProctoring ? 'select-none' : ''}`}>
      {/* Focused simulator top bar */}
      <header className="sticky top-0 z-30 bg-surface border-b border-border-hairline">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            {enforceProctoring ? (
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setExitConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-crimson-brand bg-crimson-soft hover:bg-crimson-border/30 border border-crimson-border rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isAr ? 'خروج' : 'Exit'}</span>
                </button>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-crimson-brand whitespace-nowrap">
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {isAr ? 'مراقبة الغش مفعّلة — الخروج يقفل الامتحان' : 'Anti-cheat active — leaving locks exam'}
                  </span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onExit}
                className="px-3 py-1.5 text-xs font-medium text-ink-secondary bg-canvas hover:bg-surface-muted border border-border-hairline rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {t.examExit}
              </button>
            )}
            <div className="hidden md:block min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{exam.title}</p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border text-sm font-semibold font-data tabular-nums shrink-0 ${
              lowTime
                ? 'bg-crimson-soft text-crimson-brand border-crimson-border'
                : 'bg-surface-muted text-navy border-border-hairline'
            }`}
            aria-live="polite"
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            <span>{formatDuration(remainingSeconds)}</span>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => setConfirmOpen(true)}
            className="px-4 py-2 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {t.submitExam}
          </button>
        </div>

        <div className="w-full h-1 bg-surface-muted">
          <div
            className="h-full bg-navy transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8 space-y-4">
        {enforceProctoring && fullscreenBlocked && !isFullscreen && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-amber-brand bg-amber-soft border border-amber-border rounded-xl px-4 py-3">
            <span>
              {isAr
                ? 'المتصفح قيّد الفتح التلقائي للشاشة الكاملة. تفعيل الشاشة الكاملة مطلوب، ومغادرة الصفحة تقفل الامتحان فوراً.'
                : 'Fullscreen was blocked by the browser context. Switching tabs or leaving the window will still lock the exam.'}
            </span>
            <button
              type="button"
              onClick={() => void requestEnterFullscreen()}
              className="px-3 py-1.5 font-semibold text-amber-ink bg-surface border border-amber-border rounded-lg whitespace-nowrap"
            >
              {isAr ? 'دخول الشاشة الكاملة' : 'Enter Fullscreen'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary question card */}
          <section className="lg:col-span-8 bg-surface border border-border-hairline rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-hairline">
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary tabular-nums">
                <span className="font-semibold text-navy">
                  {t.questionOf} {currentIndex + 1} / {questions.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t.typeLabels[currentQuestion.type]}</span>
                <span aria-hidden="true">·</span>
                <span>{currentQuestion.topic}</span>
              </div>

              <button
                type="button"
                onClick={() => toggleFlag(currentQuestion.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  isFlagged
                    ? 'bg-amber-soft text-amber-brand border-amber-border'
                    : 'bg-surface text-ink-secondary border-border-hairline hover:bg-canvas'
                }`}
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isFlagged ? t.flagged : t.flagQuestion}</span>
              </button>
            </div>

            <h2
              className="text-lg sm:text-xl font-semibold text-ink leading-relaxed"
              dir={exam.language === 'ar' ? 'rtl' : 'ltr'}
            >
              {currentQuestion.prompt}
            </h2>

            <div className="space-y-3" role="radiogroup" aria-label={currentQuestion.prompt}>
              {currentQuestion.options.map((opt, idx) => {
                const selected = chosenIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => selectOption(currentQuestion.id, idx)}
                    dir={exam.language === 'ar' ? 'rtl' : 'ltr'}
                    className={`w-full text-start p-4 rounded-xl border transition-colors flex items-center gap-4 min-h-[56px] ${
                      selected
                        ? 'bg-navy-soft border-navy text-ink'
                        : 'bg-surface border-border-hairline text-ink hover:bg-canvas'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-semibold shrink-0 border ${
                        selected
                          ? 'bg-navy text-on-navy border-navy'
                          : 'bg-canvas text-ink-secondary border-border-strong'
                      }`}
                    >
                      {currentQuestion.type === 'mcq' ? optionLetters[idx] : idx === 0 ? '✓' : '✕'}
                    </span>
                    <span className="text-sm sm:text-base leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-4 pt-4 border-t border-border-hairline">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-ink bg-surface border border-border-strong rounded-lg hover:bg-canvas transition-colors disabled:opacity-40 whitespace-nowrap"
              >
                {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{t.previous}</span>
              </button>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>{t.next}</span>
                  {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmOpen(true)}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-brand hover:bg-emerald-hover rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {t.submitExam}
                </button>
              )}
            </div>
          </section>

          {/* Question navigator deck */}
          <aside className="lg:col-span-4 bg-surface border border-border-hairline rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between text-sm">
              <h3 className="font-semibold text-ink">{t.questionNavigator}</h3>
              <span className="text-xs font-data tabular-nums text-ink-secondary">
                {answeredCount}/{questions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isDone = selections[q.id] !== undefined;
                const isQFlagged = Boolean(flagged[q.id]);
                let cls = 'bg-canvas text-ink-secondary border-border-hairline hover:bg-surface-muted';
                if (isCurrent) {
                  cls = 'bg-navy text-on-navy border-navy';
                } else if (isQFlagged) {
                  cls = 'bg-amber-soft text-amber-brand border-amber-border';
                } else if (isDone) {
                  cls = 'bg-emerald-soft text-emerald-brand border-emerald-border';
                }
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-lg border text-sm font-semibold font-data tabular-nums transition-colors ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-border-hairline space-y-1.5 text-xs text-ink-muted">
              <p>
                {t.answeredCount}: <strong className="text-ink font-data">{answeredCount}</strong> /{' '}
                <span className="font-data">{questions.length}</span>
              </p>
              <p>
                {t.remainingTime}: <strong className="text-ink font-data">{formatDuration(remainingSeconds)}</strong>
              </p>
            </div>
          </aside>
        </div>
      </main>

      {/* Submit confirmation modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-modal-title"
        >
          <div className="bg-surface border border-border-hairline rounded-xl p-6 max-w-md w-full space-y-4">
            <h2 id="submit-modal-title" className="text-lg font-bold text-ink">
              {t.confirmSubmitTitle}
            </h2>
            <p className="text-sm text-ink-secondary leading-relaxed">{t.confirmSubmitBody}</p>
            <div className="text-sm bg-canvas border border-border-hairline rounded-lg px-4 py-3 font-medium tabular-nums">
              {t.answeredCount}: {answeredCount} / {questions.length}
            </div>
            {answeredCount < questions.length && (
              <div className="flex items-start gap-2.5 text-sm text-amber-brand bg-amber-soft border border-amber-border rounded-lg px-4 py-3">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{t.unansweredWarning}</span>
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-border-strong rounded-lg hover:bg-canvas"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="px-5 py-2 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg disabled:opacity-60"
              >
                {submitting ? t.saving : t.confirmSubmitAction}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Manual exit warning modal for students */}
      {exitConfirmOpen && enforceProctoring && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-warning-title"
        >
          <div className="bg-surface border border-crimson-border rounded-xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-2.5 text-crimson-brand">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h2 id="exit-warning-title" className="text-lg font-bold">
                {isAr ? 'تحذير: الخروج يقفل الاختبار' : 'Warning: Exiting Locks Exam'}
              </h2>
            </div>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {isAr
                ? 'إذا خرجت من الاختبار الآن قبل تسليم الإجابات، سيتم اعتباره مغادرة وقفل الاختبار عليك فوراً، ولن تستطيع الدخول مجدداً إلا بعد سماح المعيد الذي أنشأ الاختبار أو من صفحة المصمم.'
                : 'If you leave before submitting, this exam will be locked immediately and only the TA who created it or the Designer can unlock it.'}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="px-4 py-2 text-sm font-medium text-ink bg-surface border border-border-strong rounded-lg hover:bg-canvas"
              >
                {isAr ? 'البقاء في الاختبار' : 'Stay in Exam'}
              </button>
              <button
                type="button"
                onClick={() => {
                  lockExamKeepalive(exam.id, 'manual_exit');
                  void triggerLock('manual_exit');
                }}
                className="px-5 py-2 text-sm font-semibold text-white bg-crimson-brand hover:bg-crimson-ink rounded-lg"
              >
                {isAr ? 'تأكيد الخروج وقفل الاختبار' : 'Exit & Lock Exam'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

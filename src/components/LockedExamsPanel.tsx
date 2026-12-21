import { useState } from 'react';
import { Lock, Unlock, CheckCircle2, RefreshCw } from 'lucide-react';
import { formatAttemptDate, type ExamLock, type Language, type LockReason } from '../types';

interface LockedExamsPanelProps {
  lang: Language;
  locks: ExamLock[];
  loading: boolean;
  isDesigner?: boolean;
  embedded?: boolean;
  onRefresh?: () => Promise<void> | void;
  onUnlock: (lockId: string) => Promise<void>;
}

const REASON_TEXT: Record<LockReason, { ar: string; en: string }> = {
  fullscreen_exit: {
    ar: 'خروج من وضع الشاشة الكاملة',
    en: 'Exited fullscreen mode',
  },
  tab_switch: {
    ar: 'تبديل التبويب أو تصغير التطبيق',
    en: 'Switched tab / backgrounded app',
  },
  window_blur: {
    ar: 'مغادرة نافذة المتصفح لتطبيق آخر',
    en: 'Left browser window',
  },
  manual_exit: {
    ar: 'خروج يدوي من الامتحان',
    en: 'Manual exit / back button',
  },
  page_exit: {
    ar: 'إغلاق الصفحة أو تحديثها أو مغادرة التطبيق',
    en: 'Closed / reloaded / left app',
  },
};

export function LockedExamsPanel({
  lang,
  locks,
  loading,
  isDesigner = false,
  embedded = false,
  onRefresh,
  onUnlock,
}: LockedExamsPanelProps) {
  const isAr = lang === 'ar';
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'locked' | 'all'>('locked');
  const [actionError, setActionError] = useState<string | null>(null);

  const activeCount = locks.filter((l) => l.status === 'locked').length;
  const visible = filter === 'locked' ? locks.filter((l) => l.status === 'locked') : locks;

  async function handleUnlock(lockId: string) {
    setUnlockingId(lockId);
    setActionError(null);
    try {
      await onUnlock(lockId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : isAr ? 'تعذر فتح الاختبار.' : 'Failed to unlock.');
    } finally {
      setUnlockingId(null);
    }
  }

  async function handleRefresh() {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {!embedded ? (
            <h1 className="text-2xl font-bold text-ink mb-1">
              {isAr ? 'الامتحانات المغلقة والسماح بإعادة الدخول' : 'Locked Exams & Re-entry Approvals'}
            </h1>
          ) : (
            <h2 className="text-base font-bold text-ink mb-0.5 flex items-center gap-2">
              <Lock className="w-4 h-4 text-crimson-brand" aria-hidden="true" />
              <span>
                {isAr
                  ? `الامتحانات المغلقة بسبب محاولة الغش / الخروج (${activeCount})`
                  : `Locked Exams / Anti-Cheat (${activeCount})`}
              </span>
            </h2>
          )}
          <p className="text-sm text-ink-secondary">
            {isDesigner
              ? isAr
                ? 'يمكنك من صفحة المصمم السماح بإعادة الدخول لأي طالب أُغلق اختباره في جميع الاختبارات.'
                : 'From the Designer console, you can unlock any student across all exams.'
              : isAr
              ? 'الطلاب الذين خرجوا من التطبيق أو الشاشة أثناء اختباراتك فقط. لا يمكن السماح بالدخول إلا من قِبل المعيد منشئ الاختبار أو المصمم.'
              : 'Only students locked out of exams you created. Only the exam creator TA or Designer can allow re-entry.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy bg-surface border border-border-strong rounded-lg hover:bg-surface-muted disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
          )}
          <div className="flex items-center gap-1 p-1 bg-surface border border-border-hairline rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setFilter('locked')}
              className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap ${
                filter === 'locked' ? 'bg-navy text-on-navy' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {isAr ? `مغلق حالياً (${activeCount})` : `Active Locks (${activeCount})`}
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap ${
                filter === 'all' ? 'bg-navy text-on-navy' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {isAr ? 'السجل الكامل' : 'All History'}
            </button>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="text-xs text-crimson-brand bg-crimson-soft border border-crimson-border rounded-lg px-4 py-2.5">
          {actionError}
        </div>
      )}

      <section className={`bg-surface border border-border-hairline rounded-xl overflow-hidden ${embedded ? '' : ''}`}>
        {loading ? (
          <div className="p-8 text-center text-sm text-ink-muted">{isAr ? 'جارٍ التحميل...' : 'Loading...'}</div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="w-9 h-9 text-emerald-brand mx-auto" aria-hidden="true" />
            <h3 className="text-base font-semibold text-ink">
              {isAr ? 'لا توجد امتحانات مغلقة حالياً' : 'No locked exams right now'}
            </h3>
            <p className="text-sm text-ink-muted">
              {isAr
                ? 'عندما يخرج أي طالب من التطبيق أو التبويب أو الشاشة الكاملة أثناء الاختبار سيظهر هنا فوراً.'
                : 'Any student who leaves the app, tab, or fullscreen during an exam will appear here immediately.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas border-b border-border-hairline text-xs font-semibold text-ink-secondary">
                <tr>
                  <th className="text-start px-5 py-3">{isAr ? 'الطالب' : 'Student'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'الكود' : 'Code'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'السيكشن' : 'Section'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'الامتحان' : 'Exam'}</th>
                  {isDesigner && <th className="text-start px-5 py-3">{isAr ? 'منشئ الاختبار' : 'Created By'}</th>}
                  <th className="text-start px-5 py-3">{isAr ? 'سبب الإغلاق' : 'Reason'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'الإجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {visible.map((lock) => (
                  <tr key={lock.id} className="hover:bg-canvas/70 transition-colors">
                    <td className="px-5 py-3 font-medium text-ink whitespace-nowrap">
                      {lock.studentName}
                      <span className="block text-xs text-ink-muted font-normal">{lock.academicGroup}</span>
                    </td>
                    <td className="px-5 py-3 font-data tabular-nums text-ink-secondary">{lock.studentCode}</td>
                    <td className="px-5 py-3 font-data text-navy font-semibold">{lock.studentSection || '—'}</td>
                    <td className="px-5 py-3 text-ink max-w-[220px] truncate">{lock.examTitle}</td>
                    {isDesigner && (
                      <td className="px-5 py-3 text-xs text-ink-secondary whitespace-nowrap">
                        {lock.examCreatorName || '—'}
                      </td>
                    )}
                    <td className="px-5 py-3 text-xs text-crimson-brand whitespace-nowrap">
                      {REASON_TEXT[lock.reason]?.[lang] || lock.reason}
                    </td>
                    <td className="px-5 py-3 text-xs font-semibold whitespace-nowrap">
                      {lock.status === 'locked' ? (
                        <span className="inline-flex items-center gap-1 text-crimson-brand">
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isAr ? 'مغلق' : 'Locked'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-brand">
                          <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isAr ? 'مسموح' : 'Unlocked'}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-ink-muted whitespace-nowrap">
                      {formatAttemptDate(lock.lockedAt, lang)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      {lock.status === 'locked' ? (
                        <button
                          type="button"
                          disabled={unlockingId === lock.id}
                          onClick={() => handleUnlock(lock.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-brand hover:bg-emerald-hover rounded-lg transition-colors disabled:opacity-60"
                        >
                          <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{unlockingId === lock.id ? (isAr ? 'جارٍ الفتح...' : 'Unlocking...') : isAr ? 'السماح بالدخول' : 'Allow Re-entry'}</span>
                        </button>
                      ) : (
                        <span className="text-xs text-ink-muted">{lock.unlockedBy || '—'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );

  return content;
}

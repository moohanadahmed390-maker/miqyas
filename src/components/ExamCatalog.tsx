import { useMemo, useState } from 'react';
import { Search, Trash2, Database, FileText, Lock, BarChart3 } from 'lucide-react';
import type { Exam, Language } from '../types';
import type { Translations } from '../i18n';

interface ExamCatalogProps {
  t: Translations;
  lang: Language;
  exams: Exam[];
  lockedExamIds?: Set<string>;
  loading: boolean;
  isProfessorMode: boolean;
  onStartExam: (exam: Exam) => void;
  onViewAnalytics?: (exam: Exam) => void;
  onTogglePublish: (exam: Exam) => Promise<void>;
  onDeleteExam: (exam: Exam) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  seeding: boolean;
  onGoToStudio: () => void;
}

export function ExamCatalog({
  t,
  lang,
  exams,
  lockedExamIds,
  loading,
  isProfessorMode,
  onStartExam,
  onViewAnalytics,
  onTogglePublish,
  onDeleteExam,
  onLoadSampleData,
  seeding,
  onGoToStudio,
}: ExamCatalogProps) {
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [pendingId, setPendingId] = useState<string | null>(null);

  const courses = useMemo(
    () => Array.from(new Set(exams.map((e) => e.courseName))).sort(),
    [exams],
  );

  const sections = useMemo(() => {
    const relevant = courseFilter === 'all' ? exams : exams.filter((e) => e.courseName === courseFilter);
    return Array.from(new Set(relevant.map((e) => e.sectionTitle))).sort();
  }, [exams, courseFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((exam) => {
      if (courseFilter !== 'all' && exam.courseName !== courseFilter) return false;
      if (sectionFilter !== 'all' && exam.sectionTitle !== sectionFilter) return false;
      if (!q) return true;
      return (
        exam.title.toLowerCase().includes(q) ||
        exam.courseName.toLowerCase().includes(q) ||
        exam.sectionTitle.toLowerCase().includes(q)
      );
    });
  }, [exams, search, courseFilter, sectionFilter]);

  async function handleToggle(exam: Exam) {
    setPendingId(exam.id);
    try {
      await onTogglePublish(exam);
    } finally {
      setPendingId(null);
    }
  }

  async function handleDelete(exam: Exam) {
    if (!window.confirm(t.confirmDeleteExam)) return;
    setPendingId(exam.id);
    try {
      await onDeleteExam(exam);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink mb-1">{t.examsHeading}</h1>
          <p className="text-sm text-ink-secondary">{t.examsSub}</p>
        </div>
        {isProfessorMode && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onLoadSampleData}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-navy bg-surface border border-border-strong rounded-lg hover:bg-surface-muted transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>{seeding ? t.seedingData : t.loadSampleData}</span>
            </button>
            <button
              type="button"
              onClick={onGoToStudio}
              className="px-4 py-2 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors whitespace-nowrap"
            >
              {t.navStudio}
            </button>
          </div>
        )}
      </div>

      {/* Filter toolbar */}
      <div className="bg-surface border border-border-hairline rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3.5" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full ps-10 pe-3.5 py-2 text-sm bg-canvas border border-border-hairline rounded-lg focus:bg-surface focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setSectionFilter('all');
            }}
            aria-label={t.filterAllCourses}
            className="w-full px-3 py-2 text-sm bg-canvas border border-border-hairline rounded-lg focus:bg-surface focus:outline-none focus:border-navy"
          >
            <option value="all">{t.filterAllCourses}</option>
            {courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            aria-label={t.filterAllSections}
            className="w-full px-3 py-2 text-sm bg-canvas border border-border-hairline rounded-lg focus:bg-surface focus:outline-none focus:border-navy"
          >
            <option value="all">{t.filterAllSections}</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-surface border border-border-hairline rounded-xl p-6 animate-pulse space-y-3">
              <div className="h-4 bg-surface-muted rounded w-1/3" />
              <div className="h-5 bg-surface-muted rounded w-3/4" />
              <div className="h-4 bg-surface-muted rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-surface border border-border-hairline rounded-xl p-12 text-center">
          <FileText className="w-10 h-10 text-ink-muted mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-ink mb-2">{t.noExamsTitle}</h2>
          <p className="text-sm text-ink-secondary max-w-md mx-auto mb-6">
            {isProfessorMode ? t.noExamsAdminSub : t.noExamsStudentSub}
          </p>
          {isProfessorMode && (
            <button
              type="button"
              onClick={onLoadSampleData}
              disabled={seeding}
              className="px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
            >
              {seeding ? t.seedingData : t.loadSampleData}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((exam) => {
            const busy = pendingId === exam.id;
            const isLocked = Boolean(lockedExamIds?.has(exam.id)) && !isProfessorMode;
            return (
              <article
                key={exam.id}
                className="bg-surface border border-border-hairline rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3 text-xs text-ink-muted">
                    <span className="truncate">
                      {exam.courseName}
                      {exam.isDemo ? ` · ${t.demoBadge}` : ''}
                    </span>
                    <span
                      className={`font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                        isLocked
                          ? 'text-crimson-brand'
                          : exam.status === 'published'
                          ? 'text-emerald-brand'
                          : 'text-amber-brand'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{lang === 'ar' ? 'مغلق' : 'Locked'}</span>
                        </>
                      ) : exam.status === 'published' ? (
                        t.statusPublished
                      ) : (
                        t.statusDraft
                      )}
                    </span>
                  </div>

                  <h2 className="text-lg font-semibold text-ink leading-snug">{exam.title}</h2>
                  <p className="text-sm text-ink-secondary">{exam.sectionTitle}</p>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary pt-1 tabular-nums">
                    <span>
                      {exam.questionCount} {t.questionsLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {exam.durationMinutes} {t.minutesLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{t.difficultyLabels[exam.difficulty]}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {exam.mcqRatio}% {t.typeLabels.mcq}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={exam.targetSections && exam.targetSections.length > 0 ? 'font-medium text-navy' : 'text-ink-muted'}>
                      {exam.targetSections && exam.targetSections.length > 0
                        ? lang === 'ar'
                          ? `سيكشن: ${exam.targetSections.join('، ')}`
                          : `Sections: ${exam.targetSections.join(', ')}`
                        : lang === 'ar'
                        ? 'كل السكاشن'
                        : 'All sections'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border-hairline">
                  {isLocked ? (
                    <div className="flex items-center gap-2 text-xs font-medium text-crimson-brand">
                      <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {lang === 'ar'
                          ? 'مغلق — بانتظار سماح المعيد منشئ الاختبار أو المصمم'
                          : 'Locked — awaiting exam creator TA or Designer approval'}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStartExam(exam)}
                      className="px-4 py-2 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors whitespace-nowrap"
                    >
                      {t.startExam}
                    </button>
                  )}

                  {isProfessorMode && (
                    <div className="flex items-center gap-2">
                      {onViewAnalytics && (
                        <button
                          type="button"
                          onClick={() => onViewAnalytics(exam)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-navy bg-navy-soft hover:bg-border-hairline rounded-lg transition-colors whitespace-nowrap"
                        >
                          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{lang === 'ar' ? 'تحليل' : 'Analytics'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggle(exam)}
                        className="px-3 py-2 text-xs font-medium text-navy bg-surface-muted hover:bg-border-hairline rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {exam.status === 'published' ? t.unpublishExam : t.publishExam}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(exam)}
                        aria-label={t.deleteExam}
                        className="p-2 text-crimson-brand hover:bg-crimson-soft rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}


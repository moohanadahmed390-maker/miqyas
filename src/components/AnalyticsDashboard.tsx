import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  Download,
  Search,
  Database,
  RefreshCw,
  AlertTriangle,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  BarChart3,
  Clock,
  FileText,
  Users,
} from 'lucide-react';
import {
  formatAttemptDate,
  formatDuration,
  sanitizeCsvCell,
  type Attempt,
  type Exam,
  type Language,
} from '../types';
import type { Translations } from '../i18n';
import { generateCohortBriefApi } from '../lib/api';
import { getThemePreset, type ThemeId } from '../lib/themes';

interface AnalyticsDashboardProps {
  t: Translations;
  lang: Language;
  theme: ThemeId;
  exams: Exam[];
  attempts: Attempt[];
  loading: boolean;
  seeding: boolean;
  initialExamId?: string | null;
  onSelectedExamChange?: (examId: string | null) => void;
  onLoadSampleData: () => Promise<void>;
  onClearDemoData: () => Promise<void>;
}

type SortKey = 'universityId' | 'score' | 'date';

function getAttemptTimestamp(value: Attempt['submittedAt']): number {
  if (!value) return 0;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object' && value !== null) {
    if ('toDate' in value && typeof value.toDate === 'function') {
      return value.toDate().getTime();
    }
    if ('seconds' in value && typeof value.seconds === 'number') {
      return value.seconds * 1000;
    }
  }
  return 0;
}

interface ExamMetrics {
  exam: Exam;
  attempts: Attempt[];
  total: number;
  average: number;
  passRate: number;
  highest: number;
  lowest: number;
  avgTimeSeconds: number;
  weakestTopic: string;
  weakestPct: number | null;
  buckets: [number, number, number, number]; // 0-39, 40-59, 60-79, 80-100
}

function computeExamMetrics(exam: Exam, examAttempts: Attempt[]): ExamMetrics {
  const total = examAttempts.length;
  const buckets: [number, number, number, number] = [0, 0, 0, 0];
  if (total === 0) {
    return {
      exam,
      attempts: examAttempts,
      total: 0,
      average: 0,
      passRate: 0,
      highest: 0,
      lowest: 0,
      avgTimeSeconds: 0,
      weakestTopic: '—',
      weakestPct: null,
      buckets,
    };
  }

  let sumScore = 0;
  let passedCount = 0;
  let highest = -1;
  let lowest = 101;
  let sumTime = 0;
  const topicMap = new Map<string, { correct: number; total: number }>();

  for (const att of examAttempts) {
    sumScore += att.score;
    if (att.passed) passedCount += 1;
    if (att.score > highest) highest = att.score;
    if (att.score < lowest) lowest = att.score;
    sumTime += Number(att.timeSpentSeconds) || 0;

    if (att.score < 40) buckets[0] += 1;
    else if (att.score < 60) buckets[1] += 1;
    else if (att.score < 80) buckets[2] += 1;
    else buckets[3] += 1;

    for (const ans of att.answers) {
      const cur = topicMap.get(ans.topic) || { correct: 0, total: 0 };
      cur.total += 1;
      if (ans.isCorrect) cur.correct += 1;
      topicMap.set(ans.topic, cur);
    }
  }

  let weakestTopic = '—';
  let weakestPct: number | null = null;
  topicMap.forEach((val, key) => {
    const pct = Math.round((val.correct / val.total) * 100);
    if (weakestPct === null || pct < weakestPct) {
      weakestPct = pct;
      weakestTopic = key;
    }
  });

  return {
    exam,
    attempts: examAttempts,
    total,
    average: Math.round(sumScore / total),
    passRate: Math.round((passedCount / total) * 100),
    highest,
    lowest,
    avgTimeSeconds: Math.round(sumTime / total),
    weakestTopic,
    weakestPct,
    buckets,
  };
}

export function AnalyticsDashboard({
  t,
  lang,
  theme,
  exams,
  attempts,
  loading,
  seeding,
  initialExamId = null,
  onSelectedExamChange,
  onLoadSampleData,
  onClearDemoData,
}: AnalyticsDashboardProps) {
  const isAr = lang === 'ar';
  const chartColors = getThemePreset(theme).chart;

  const [selectedExamId, setSelectedExamId] = useState<string | null>(initialExamId);
  const [examSearch, setExamSearch] = useState('');
  const [examCourseFilter, setExamCourseFilter] = useState('all');

  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  // Store AI briefs keyed by examId so switching exams never leaks another exam's analysis
  const [briefsByExam, setBriefsByExam] = useState<Record<string, string>>({});
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  useEffect(() => {
    if (initialExamId !== undefined) {
      setSelectedExamId(initialExamId);
    }
  }, [initialExamId]);

  useEffect(() => {
    // Clear detail view if the selected exam was deleted
    if (selectedExamId && !loading && !exams.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(null);
      onSelectedExamChange?.(null);
    }
  }, [selectedExamId, exams, loading, onSelectedExamChange]);

  function openExamAnalytics(examId: string | null) {
    setSelectedExamId(examId);
    setSearch('');
    setPage(1);
    setBriefError(null);
    onSelectedExamChange?.(examId);
  }

  const hasDemo = useMemo(
    () => attempts.some((a) => a.isDemo) || exams.some((e) => e.isDemo),
    [attempts, exams],
  );

  // Group attempts by examId in O(N)
  const attemptsByExamId = useMemo(() => {
    const map = new Map<string, Attempt[]>();
    for (const att of attempts) {
      const list = map.get(att.examId) || [];
      list.push(att);
      map.set(att.examId, list);
    }
    return map;
  }, [attempts]);

  const allExamMetrics = useMemo(
    () => exams.map((exam) => computeExamMetrics(exam, attemptsByExamId.get(exam.id) || [])),
    [exams, attemptsByExamId],
  );

  const courses = useMemo(
    () => Array.from(new Set(exams.map((e) => e.courseName))).sort(),
    [exams],
  );

  const filteredExamCards = useMemo(() => {
    const q = examSearch.trim().toLowerCase();
    return allExamMetrics.filter(({ exam }) => {
      if (examCourseFilter !== 'all' && exam.courseName !== examCourseFilter) return false;
      if (!q) return true;
      return (
        exam.title.toLowerCase().includes(q) ||
        exam.courseName.toLowerCase().includes(q) ||
        exam.sectionTitle.toLowerCase().includes(q)
      );
    });
  }, [allExamMetrics, examSearch, examCourseFilter]);

  const activeMetrics = useMemo(
    () => (selectedExamId ? allExamMetrics.find((m) => m.exam.id === selectedExamId) || null : null),
    [allExamMetrics, selectedExamId],
  );

  const scopedAttempts = useMemo(() => activeMetrics?.attempts || [], [activeMetrics]);

  const distributionData = useMemo(() => {
    const b = activeMetrics?.buckets || [0, 0, 0, 0];
    return [
      { range: '0-39', count: b[0], color: chartColors.danger },
      { range: '40-59', count: b[1], color: chartColors.warning },
      { range: '60-79', count: b[2], color: chartColors.primary },
      { range: '80-100', count: b[3], color: chartColors.success },
    ];
  }, [activeMetrics, chartColors]);

  const topicAccuracyData = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    scopedAttempts.forEach((a) => {
      a.answers.forEach((ans) => {
        const cur = map.get(ans.topic) || { correct: 0, total: 0 };
        cur.total += 1;
        if (ans.isCorrect) cur.correct += 1;
        map.set(ans.topic, cur);
      });
    });
    return Array.from(map.entries())
      .map(([topic, val]) => ({
        topic: topic.length > 22 ? `${topic.slice(0, 22)}…` : topic,
        fullTopic: topic,
        accuracy: Math.round((val.correct / val.total) * 100),
        total: val.total,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [scopedAttempts]);

  const topMissedQuestions = useMemo(() => {
    const map = new Map<string, { prompt: string; topic: string; missed: number; total: number }>();
    scopedAttempts.forEach((a) => {
      a.answers.forEach((ans) => {
        const key = ans.prompt.slice(0, 120);
        const cur = map.get(key) || { prompt: ans.prompt, topic: ans.topic, missed: 0, total: 0 };
        cur.total += 1;
        if (!ans.isCorrect) cur.missed += 1;
        map.set(key, cur);
      });
    });
    return Array.from(map.values())
      .filter((item) => item.missed > 0)
      .map((item) => ({
        ...item,
        missedPct: Math.round((item.missed / item.total) * 100),
      }))
      .sort((a, b) => b.missedPct - a.missedPct || b.missed - a.missed)
      .slice(0, 6);
  }, [scopedAttempts]);

  const tableRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = scopedAttempts.filter((a) => {
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.universityId.toLowerCase().includes(q) ||
        a.academicGroup.toLowerCase().includes(q)
      );
    });
    return filtered.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'universityId') return a.universityId.localeCompare(b.universityId) * mul;
      if (sortKey === 'score') return (a.score - b.score) * mul;
      return (getAttemptTimestamp(a.submittedAt) - getAttemptTimestamp(b.submittedAt)) * mul;
    });
  }, [scopedAttempts, search, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'universityId' ? 'asc' : 'desc');
    }
  }

  function handleExportCsv() {
    if (!activeMetrics) return;
    const headers = [
      t.studentNameCol,
      t.universityIdCol,
      t.groupCol,
      t.tableExam,
      t.tableCourse,
      t.tableScore,
      t.correctCol,
      t.tableStatus,
      isAr ? 'الزمن' : 'Time Spent',
      t.tableDate,
    ];
    const rows = tableRows.map((a) => [
      a.studentName,
      a.universityId,
      a.academicGroup,
      a.examTitle,
      a.courseName,
      `${a.score}%`,
      `${a.correctCount}/${a.totalQuestions}`,
      a.passed ? t.passedLabel : t.needsReviewLabel,
      formatDuration(a.timeSpentSeconds),
      formatAttemptDate(a.submittedAt, lang),
    ]);
    const csvLines = [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([`\uFEFF${csvLines}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const safeSlug = activeMetrics.exam.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const link = document.createElement('a');
    link.href = url;
    link.download = `miqyas_${safeSlug}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleGenerateBrief() {
    if (!activeMetrics || scopedAttempts.length === 0) return;
    const examId = activeMetrics.exam.id;
    setBriefLoading(true);
    setBriefError(null);
    try {
      const insight = await generateCohortBriefApi({
        language: lang,
        examTitle: activeMetrics.exam.title,
        totalAttempts: activeMetrics.total,
        averageScore: activeMetrics.average,
        passRate: activeMetrics.passRate,
        weakTopics: topicAccuracyData.slice(0, 5),
        topMissed: topMissedQuestions.slice(0, 5).map((q) => ({
          topic: q.topic,
          missedPct: q.missedPct,
          prompt: q.prompt.slice(0, 140),
        })),
      });
      setBriefsByExam((prev) => ({ ...prev, [examId]: insight || '' }));
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Insight generation failed');
    } finally {
      setBriefLoading(false);
    }
  }

  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  // ─── View 1: Individual Exams Overview Cards ───
  if (!activeMetrics) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink mb-1">
              {isAr ? 'تحليل الاختبارات — كل اختبار بمفرده' : 'Exam Analytics — By Individual Exam'}
            </h1>
            <p className="text-sm text-ink-secondary">
              {isAr
                ? 'اختر أي اختبار لعرض تحليل درجاته، المحاور الأضعف، الأسئلة الأكثر خطأً، ونتائج الطلاب الخاصة به منفصلة.'
                : 'Select any exam to inspect its isolated score distribution, weakest topics, missed questions, and student results.'}
            </p>
          </div>
          {hasDemo && (
            <button
              type="button"
              onClick={onClearDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-crimson-brand bg-surface border border-crimson-border hover:bg-crimson-soft rounded-lg whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.clearDemoData}</span>
            </button>
          )}
        </div>

        {exams.length > 0 && (
          <div className="bg-surface border border-border-hairline rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-8 relative">
              <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3.5" aria-hidden="true" />
              <input
                type="text"
                value={examSearch}
                onChange={(e) => setExamSearch(e.target.value)}
                placeholder={isAr ? 'ابحث باسم الاختبار أو المقرر أو السكشن...' : 'Search by exam title, course, or section...'}
                className="w-full ps-10 pe-3.5 py-2 text-sm bg-canvas border border-border-hairline rounded-lg focus:bg-surface focus:outline-none focus:border-navy"
              />
            </div>
            <div className="md:col-span-4">
              <select
                value={examCourseFilter}
                onChange={(e) => setExamCourseFilter(e.target.value)}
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
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="bg-surface border border-border-hairline rounded-xl p-6 animate-pulse space-y-4">
                <div className="h-4 bg-surface-muted rounded w-1/3" />
                <div className="h-5 bg-surface-muted rounded w-3/4" />
                <div className="h-14 bg-surface-muted rounded w-full" />
              </div>
            ))}
          </div>
        ) : exams.length === 0 ? (
          <div className="bg-surface border border-border-hairline rounded-xl p-12 text-center">
            <Database className="w-10 h-10 text-ink-muted mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-ink mb-2">{t.emptyAnalyticsTitle}</h2>
            <p className="text-sm text-ink-secondary max-w-md mx-auto mb-6">{t.emptyAnalyticsSub}</p>
            <button
              type="button"
              disabled={seeding}
              onClick={onLoadSampleData}
              className="px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg disabled:opacity-60"
            >
              {seeding ? t.seedingData : t.loadSampleData}
            </button>
          </div>
        ) : filteredExamCards.length === 0 ? (
          <div className="bg-surface border border-border-hairline rounded-xl p-10 text-center text-sm text-ink-muted">
            {isAr ? 'لا توجد اختبارات مطابقة للبحث.' : 'No exams match your search.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredExamCards.map((m) => {
              const { exam } = m;
              const targetLabel =
                exam.targetSections && exam.targetSections.length > 0
                  ? isAr
                    ? `سيكشن: ${exam.targetSections.join('، ')}`
                    : `Sec: ${exam.targetSections.join(', ')}`
                  : isAr
                  ? 'كل السكاشن'
                  : 'All sections';

              return (
                <article
                  key={exam.id}
                  className="bg-surface border border-border-hairline rounded-xl p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3 text-xs text-ink-muted">
                      <span className="truncate">
                        {exam.courseName} · {targetLabel}
                        {exam.isDemo ? ` · ${t.demoBadge}` : ''}
                      </span>
                      <span
                        className={`font-semibold whitespace-nowrap shrink-0 ${
                          exam.status === 'published' ? 'text-emerald-brand' : 'text-amber-brand'
                        }`}
                      >
                        {exam.status === 'published' ? t.statusPublished : t.statusDraft}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-lg font-bold text-ink leading-snug">{exam.title}</h2>
                      <p className="text-xs text-ink-secondary mt-1">{exam.sectionTitle}</p>
                    </div>

                    {m.total === 0 ? (
                      <div className="bg-canvas border border-border-hairline rounded-lg px-4 py-4 text-xs text-ink-muted flex items-center gap-2">
                        <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {isAr
                            ? 'لا توجد محاولات طلاب لهذا الاختبار بعد.'
                            : 'No student attempts recorded for this exam yet.'}
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-canvas border border-border-hairline rounded-lg p-3.5 text-xs">
                          <div>
                            <span className="block text-ink-muted mb-0.5">{t.kpiAttempts}</span>
                            <strong className="font-data text-base text-ink tabular-nums">{m.total}</strong>
                          </div>
                          <div>
                            <span className="block text-ink-muted mb-0.5">{t.kpiAverage}</span>
                            <strong className="font-data text-base text-navy tabular-nums">{m.average}%</strong>
                          </div>
                          <div>
                            <span className="block text-ink-muted mb-0.5">{t.kpiPassRate}</span>
                            <strong
                              className={`font-data text-base tabular-nums ${
                                m.passRate >= 60 ? 'text-emerald-brand' : 'text-crimson-brand'
                              }`}
                            >
                              {m.passRate}%
                            </strong>
                          </div>
                          <div>
                            <span className="block text-ink-muted mb-0.5">{isAr ? 'متوسط الزمن' : 'Avg Time'}</span>
                            <strong className="font-data text-base text-ink tabular-nums">
                              {formatDuration(m.avgTimeSeconds)}
                            </strong>
                          </div>
                        </div>

                        {/* Proportional score distribution bar */}
                        <div className="space-y-1.5">
                          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                            {m.buckets[0] > 0 && (
                              <div
                                style={{
                                  width: `${(m.buckets[0] / m.total) * 100}%`,
                                  backgroundColor: chartColors.danger,
                                }}
                                title={`0-39%: ${m.buckets[0]}`}
                              />
                            )}
                            {m.buckets[1] > 0 && (
                              <div
                                style={{
                                  width: `${(m.buckets[1] / m.total) * 100}%`,
                                  backgroundColor: chartColors.warning,
                                }}
                                title={`40-59%: ${m.buckets[1]}`}
                              />
                            )}
                            {m.buckets[2] > 0 && (
                              <div
                                style={{
                                  width: `${(m.buckets[2] / m.total) * 100}%`,
                                  backgroundColor: chartColors.primary,
                                }}
                                title={`60-79%: ${m.buckets[2]}`}
                              />
                            )}
                            {m.buckets[3] > 0 && (
                              <div
                                style={{
                                  width: `${(m.buckets[3] / m.total) * 100}%`,
                                  backgroundColor: chartColors.success,
                                }}
                                title={`80-100%: ${m.buckets[3]}`}
                              />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted tabular-nums">
                            <span>
                              {isAr ? `أعلى: ${m.highest}% · أقل: ${m.lowest}%` : `High: ${m.highest}% · Low: ${m.lowest}%`}
                            </span>
                            {m.weakestPct !== null && (
                              <span className="text-crimson-brand truncate max-w-[220px]">
                                {isAr ? `أضعف محور: ${m.weakestTopic} (${m.weakestPct}%)` : `Weakest: ${m.weakestTopic} (${m.weakestPct}%)`}
                              </span>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border-hairline flex items-center justify-between gap-3">
                    <span className="text-xs text-ink-muted tabular-nums">
                      {exam.questionCount} {t.questionsLabel} · {exam.durationMinutes} {t.minutesLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => openExamAnalytics(exam.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors whitespace-nowrap"
                    >
                      <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isAr ? 'عرض تحليل الاختبار' : 'View Exam Analytics'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ─── View 2: Single Exam Deep-Dive Report ───
  const { exam } = activeMetrics;
  const currentBrief = briefsByExam[exam.id] || '';
  const targetLabel =
    exam.targetSections && exam.targetSections.length > 0
      ? isAr
        ? `سكاشن: ${exam.targetSections.join('، ')}`
        : `Sections: ${exam.targetSections.join(', ')}`
      : isAr
      ? 'كل السكاشن'
      : 'All sections';

  return (
    <div className="space-y-6">
      {/* Header with back button & quick exam switcher */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => openExamAnalytics(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:text-navy-hover"
          >
            <BackIcon className="w-4 h-4" aria-hidden="true" />
            <span>{isAr ? 'العودة لقائمة جميع الاختبارات' : 'Back to All Exams'}</span>
          </button>
          <h1 className="text-2xl font-bold text-ink leading-snug">{exam.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <span>{exam.courseName}</span>
            <span aria-hidden="true">·</span>
            <span>{exam.sectionTitle}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-navy font-medium">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{targetLabel}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {exam.questionCount} {t.questionsLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {exam.durationMinutes} {t.minutesLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={exam.id}
            onChange={(e) => openExamAnalytics(e.target.value)}
            aria-label={isAr ? 'التبديل إلى اختبار آخر' : 'Switch exam'}
            className="px-3.5 py-2 text-sm bg-surface border border-border-strong rounded-lg max-w-[260px]"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeMetrics.total === 0 ? (
        <div className="bg-surface border border-border-hairline rounded-xl p-12 text-center space-y-3">
          <FileText className="w-10 h-10 text-ink-muted mx-auto" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-ink">
            {isAr ? 'لا توجد محاولات مسجلة لهذا الاختبار بعد' : 'No attempts recorded for this exam yet'}
          </h2>
          <p className="text-sm text-ink-secondary max-w-md mx-auto">
            {isAr
              ? 'بمجرد أن يُنهي الطلاب هذا الاختبار ستظهر هنا جميع الإحصائيات والرسوم البيانية وأضعف المحاور الخاصة به.'
              : 'Once students submit this exam, its charts, topic mastery breakdown, and results table will appear here.'}
          </p>
        </div>
      ) : (
        <>
          {/* Single-exam KPI strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-surface border border-border-hairline rounded-xl p-5">
              <p className="text-xs text-ink-muted mb-2">{t.kpiAttempts}</p>
              <p className="text-3xl font-bold font-data tabular-nums text-ink">{activeMetrics.total}</p>
            </div>
            <div className="bg-surface border border-border-hairline rounded-xl p-5">
              <p className="text-xs text-ink-muted mb-2">{t.kpiAverage}</p>
              <p className="text-3xl font-bold font-data tabular-nums text-navy">{activeMetrics.average}%</p>
              <p className="text-[11px] text-ink-muted font-data tabular-nums mt-1">
                {isAr
                  ? `أعلى: ${activeMetrics.highest}% · أقل: ${activeMetrics.lowest}%`
                  : `High: ${activeMetrics.highest}% · Low: ${activeMetrics.lowest}%`}
              </p>
            </div>
            <div className="bg-surface border border-border-hairline rounded-xl p-5">
              <p className="text-xs text-ink-muted mb-2">{t.kpiPassRate}</p>
              <p
                className={`text-3xl font-bold font-data tabular-nums ${
                  activeMetrics.passRate >= 60 ? 'text-emerald-brand' : 'text-crimson-brand'
                }`}
              >
                {activeMetrics.passRate}%
              </p>
            </div>
            <div className="bg-surface border border-border-hairline rounded-xl p-5">
              <p className="text-xs text-ink-muted mb-2 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isAr ? 'متوسط زمن الحل' : 'Avg Completion Time'}</span>
              </p>
              <p className="text-3xl font-bold font-data tabular-nums text-ink">
                {formatDuration(activeMetrics.avgTimeSeconds)}
              </p>
            </div>
            <div className="bg-surface border border-border-hairline rounded-xl p-5">
              <p className="text-xs text-ink-muted mb-2">{t.kpiWeakestTopic}</p>
              <p className="text-sm font-semibold text-crimson-brand leading-snug">
                {activeMetrics.weakestPct !== null
                  ? `${activeMetrics.weakestTopic} (${activeMetrics.weakestPct}%)`
                  : '—'}
              </p>
            </div>
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-6 bg-surface border border-border-hairline rounded-xl p-6">
              <h2 className="text-base font-semibold text-ink mb-4">{t.scoreDistributionTitle}</h2>
              <div className="h-[250px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distributionData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                    <XAxis dataKey="range" tick={{ fill: chartColors.tickMuted, fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fill: chartColors.tickMuted, fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: chartColors.tooltipBg,
                        borderColor: chartColors.tooltipBorder,
                        color: chartColors.tooltipText,
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {distributionData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-6 bg-surface border border-border-hairline rounded-xl p-6">
              <h2 className="text-base font-semibold text-ink mb-4">{t.weakTopicsTitle}</h2>
              <div className="h-[250px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topicAccuracyData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: chartColors.tickMuted, fontSize: 12 }} />
                    <YAxis type="category" dataKey="topic" width={130} tick={{ fill: chartColors.tick, fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: chartColors.tooltipBg,
                        borderColor: chartColors.tooltipBorder,
                        color: chartColors.tooltipText,
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="accuracy" radius={[0, 6, 6, 0]}>
                      {topicAccuracyData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            entry.accuracy < 60
                              ? chartColors.danger
                              : entry.accuracy < 80
                              ? chartColors.primary
                              : chartColors.success
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Executive Brief for this specific exam */}
          <section className="bg-surface border border-border-hairline rounded-xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">
                {isAr ? 'التشخيص الأكاديمي لهذا الاختبار' : 'AI Diagnostic Brief for This Exam'}
              </h2>
              <button
                type="button"
                disabled={briefLoading}
                onClick={handleGenerateBrief}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${briefLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{briefLoading ? t.generating : t.generateCohortBrief}</span>
              </button>
            </div>
            {briefError ? (
              <p className="text-sm text-crimson-brand">{briefError}</p>
            ) : currentBrief ? (
              <p className="text-sm text-ink leading-relaxed whitespace-pre-line">{currentBrief}</p>
            ) : (
              <p className="text-sm text-ink-muted">
                {isAr
                  ? 'اضغط على الزر لتوليد تشخيص أكاديمي خاص بهذا الاختبار فقط يوضح أضعف المفاهيم وتوصية عملية.'
                  : 'Generate a concise diagnostic brief tailored strictly to this exam’s results.'}
              </p>
            )}
          </section>

          {/* Top Missed Questions panel */}
          <section className="bg-surface border border-border-hairline rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-crimson-brand" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">{t.topMissedTitle}</h2>
            </div>

            {topMissedQuestions.length === 0 ? (
              <p className="text-sm text-ink-muted">{t.topMissedEmpty}</p>
            ) : (
              <div className="divide-y divide-border-hairline">
                {topMissedQuestions.map((item, idx) => (
                  <div key={idx} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-ink-muted">{item.topic}</p>
                      <p className="text-sm font-medium text-ink leading-snug">{item.prompt}</p>
                    </div>
                    <div className="shrink-0 sm:text-end min-w-[140px]">
                      <p className="text-sm font-bold font-data tabular-nums text-crimson-brand">
                        {item.missedPct}% {t.missedByPct}
                      </p>
                      <p className="text-xs font-data tabular-nums text-ink-muted">
                        {item.missed} / {item.total}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Student Results Table for this exam */}
          <section className="bg-surface border border-border-hairline rounded-xl overflow-hidden">
            <div className="p-5 border-b border-border-hairline flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-ink">{t.studentResultsTitle}</h2>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder={isAr ? 'بحث بالاسم أو الرقم الجامعي...' : 'Search name or ID...'}
                    className="ps-9 pe-3 py-2 text-xs bg-canvas border border-border-hairline rounded-lg focus:bg-surface focus:outline-none focus:border-navy w-56"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-canvas rounded-lg text-xs">
                  {(['universityId', 'score', 'date'] as SortKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleSort(key)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                        sortKey === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {key === 'universityId' ? t.sortById : key === 'score' ? t.sortByScore : t.sortByDate}{' '}
                      {sortKey === key ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.exportCsv}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-canvas border-b border-border-hairline text-xs font-semibold text-ink-secondary">
                  <tr>
                    <th className="text-start px-5 py-3">{t.studentNameCol}</th>
                    <th className="text-start px-5 py-3">{t.universityIdCol}</th>
                    <th className="text-start px-5 py-3">{t.groupCol}</th>
                    <th className="text-start px-5 py-3">{t.correctCol}</th>
                    <th className="text-start px-5 py-3">{t.tableScore}</th>
                    <th className="text-start px-5 py-3">{isAr ? 'الزمن' : 'Time'}</th>
                    <th className="text-start px-5 py-3">{t.tableStatus}</th>
                    <th className="text-start px-5 py-3">{t.tableDate}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {tableRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => (
                    <tr key={row.id} className="hover:bg-canvas/70 transition-colors">
                      <td className="px-5 py-3 font-medium text-ink whitespace-nowrap">
                        {row.studentName}
                        {row.isDemo ? <span className="ms-2 text-xs text-ink-muted">({t.demoBadge})</span> : null}
                      </td>
                      <td className="px-5 py-3 font-data tabular-nums text-ink-secondary">{row.universityId}</td>
                      <td className="px-5 py-3 text-ink-secondary text-xs whitespace-nowrap">{row.academicGroup}</td>
                      <td className="px-5 py-3 font-data tabular-nums text-ink-secondary">
                        {row.correctCount}/{row.totalQuestions}
                      </td>
                      <td className="px-5 py-3 font-data tabular-nums font-semibold text-ink">{row.score}%</td>
                      <td className="px-5 py-3 font-data tabular-nums text-xs text-ink-secondary">
                        {formatDuration(row.timeSpentSeconds)}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            row.passed ? 'text-emerald-brand' : 'text-crimson-brand'
                          }`}
                        >
                          {row.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{row.passed ? t.passedLabel : t.needsReviewLabel}</span>
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-ink-muted whitespace-nowrap">
                        {formatAttemptDate(row.submittedAt, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {tableRows.length > PAGE_SIZE && (() => {
              const totalPages = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE));
              const safePage = Math.min(page, totalPages);
              return (
                <div className="px-5 py-3 border-t border-border-hairline bg-canvas/60 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary">
                  <span className="tabular-nums">
                    {isAr
                      ? `عرض ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, tableRows.length)} من ${tableRows.length} نتيجة`
                      : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, tableRows.length)} of ${tableRows.length} results`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-lg bg-surface border border-border-strong font-medium hover:bg-surface-muted disabled:opacity-45"
                    >
                      {isAr ? 'السابق' : 'Previous'}
                    </button>
                    <span className="font-data tabular-nums px-1">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1.5 rounded-lg bg-surface border border-border-strong font-medium hover:bg-surface-muted disabled:opacity-45"
                    >
                      {isAr ? 'التالي' : 'Next'}
                    </button>
                  </div>
                </div>
              );
            })()}
          </section>
        </>
      )}
    </div>
  );
}

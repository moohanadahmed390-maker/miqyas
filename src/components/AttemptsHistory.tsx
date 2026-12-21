import { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { CheckCircle2, AlertCircle, History } from 'lucide-react';
import { formatAttemptDate, formatDuration, type Attempt, type Language } from '../types';
import type { Translations } from '../i18n';
import { getThemePreset, type ThemeId } from '../lib/themes';

interface AttemptsHistoryProps {
  t: Translations;
  lang: Language;
  theme: ThemeId;
  attempts: Attempt[];
  loading: boolean;
  onOpenReport: (attempt: Attempt) => void;
  onGoToExams: () => void;
}

export function AttemptsHistory({
  t,
  lang,
  theme,
  attempts,
  loading,
  onOpenReport,
  onGoToExams,
}: AttemptsHistoryProps) {
  const chartColors = getThemePreset(theme).chart;
  const realOrOwnAttempts = useMemo(
    () => attempts.filter((a) => !a.isDemo),
    [attempts],
  );

  const chartData = useMemo(() => {
    return [...realOrOwnAttempts]
      .reverse()
      .map((a, idx) => ({
        index: `#${idx + 1}`,
        score: a.score,
        exam: a.examTitle,
      }));
  }, [realOrOwnAttempts]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink mb-1">{t.attemptsHeading}</h1>
        <p className="text-sm text-ink-secondary">{t.attemptsSub}</p>
      </div>

      {loading ? (
        <div className="bg-surface border border-border-hairline rounded-xl p-8 animate-pulse space-y-4">
          <div className="h-5 bg-surface-muted rounded w-1/4" />
          <div className="h-40 bg-surface-muted rounded w-full" />
        </div>
      ) : realOrOwnAttempts.length === 0 ? (
        <div className="bg-surface border border-border-hairline rounded-xl p-12 text-center">
          <History className="w-10 h-10 text-ink-muted mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-ink mb-2">{t.noAttemptsTitle}</h2>
          <p className="text-sm text-ink-secondary max-w-md mx-auto mb-6">{t.noAttemptsSub}</p>
          <button
            type="button"
            onClick={onGoToExams}
            className="px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg"
          >
            {t.navExams}
          </button>
        </div>
      ) : (
        <>
          {chartData.length >= 2 && (
            <section className="bg-surface border border-border-hairline rounded-xl p-6">
              <h2 className="text-base font-semibold text-ink mb-4">
                {t.progressionChartTitle}
              </h2>
              <div className="h-[240px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={chartColors.primary} stopOpacity={0.28} />
                        <stop offset="95%" stopColor={chartColors.primary} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                    <XAxis dataKey="index" tick={{ fill: chartColors.tickMuted, fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: chartColors.tickMuted, fontSize: 12 }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: chartColors.tooltipBg,
                        borderColor: chartColors.tooltipBorder,
                        color: chartColors.tooltipText,
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke={chartColors.primary}
                      strokeWidth={2}
                      fill="url(#scoreGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="bg-surface border border-border-hairline rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-canvas border-b border-border-hairline text-xs font-semibold text-ink-secondary">
                  <tr>
                    <th className="text-start px-5 py-3.5">{t.tableExam}</th>
                    <th className="text-start px-5 py-3.5">{t.tableCourse}</th>
                    <th className="text-start px-5 py-3.5">{t.tableScore}</th>
                    <th className="text-start px-5 py-3.5">{t.tableStatus}</th>
                    <th className="text-start px-5 py-3.5">{t.tableTime}</th>
                    <th className="text-start px-5 py-3.5">{t.tableDate}</th>
                    <th className="text-start px-5 py-3.5">{t.tableAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {realOrOwnAttempts.map((att) => (
                    <tr key={att.id} className="hover:bg-canvas/70 transition-colors">
                      <td className="px-5 py-3.5 font-medium text-ink max-w-[240px] truncate">
                        {att.examTitle}
                      </td>
                      <td className="px-5 py-3.5 text-ink-secondary whitespace-nowrap">{att.courseName}</td>
                      <td className="px-5 py-3.5 font-data tabular-nums font-semibold text-ink">
                        {att.score}%
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            att.passed ? 'text-emerald-brand' : 'text-crimson-brand'
                          }`}
                        >
                          {att.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{att.passed ? t.passedLabel : t.needsReviewLabel}</span>
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-data tabular-nums text-ink-secondary">
                        {formatDuration(att.timeSpentSeconds)}
                      </td>
                      <td className="px-5 py-3.5 text-ink-secondary whitespace-nowrap">
                        {formatAttemptDate(att.submittedAt, lang)}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenReport(att)}
                          className="text-xs font-semibold text-navy hover:underline"
                        >
                          {t.viewReport}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

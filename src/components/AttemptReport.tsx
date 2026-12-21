import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, RefreshCw, AlertCircle } from 'lucide-react';
import { formatAttemptDate, formatDuration, type Attempt, type Language, type Question } from '../types';
import type { Translations } from '../i18n';
import { refreshAttemptFeedbackApi } from '../lib/api';

interface AttemptReportProps {
  t: Translations;
  lang: Language;
  attempt: Attempt;
  questions?: Question[];
  onBackToExams: () => void;
  onViewAttempts: () => void;
  onFeedbackUpdated?: (attemptId: string, feedback: string) => void;
}

export function AttemptReport({
  t,
  lang,
  attempt,
  questions = [],
  onBackToExams,
  onViewAttempts,
  onFeedbackUpdated,
}: AttemptReportProps) {
  const [aiFeedback, setAiFeedback] = useState(attempt.aiFeedback || '');
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const questionMap = new Map(questions.map((q) => [q.id, q]));

  async function requestAiFeedback() {
    setLoadingAi(true);
    setAiError(null);
    try {
      const next = (await refreshAttemptFeedbackApi(attempt.id, lang)).trim();
      if (next) {
        setAiFeedback(next);
        onFeedbackUpdated?.(attempt.id, next);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI feedback request failed');
    } finally {
      setLoadingAi(false);
    }
  }

  useEffect(() => {
    setAiFeedback(attempt.aiFeedback || '');
    if (!attempt.aiFeedback && !attempt.isDemo) {
      void requestAiFeedback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt.id]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-ink-muted mb-1">
            {attempt.courseName} · {attempt.sectionTitle} · {formatAttemptDate(attempt.submittedAt, lang)}
          </p>
          <h1 className="text-2xl font-bold text-ink">{t.resultHeading}</h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onViewAttempts}
            className="px-4 py-2 text-sm font-medium text-navy bg-surface border border-border-strong rounded-lg hover:bg-surface-muted whitespace-nowrap"
          >
            {t.viewMyAttempts}
          </button>
          <button
            type="button"
            onClick={onBackToExams}
            className="px-4 py-2 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg whitespace-nowrap"
          >
            {t.backToExams}
          </button>
        </div>
      </div>

      {/* KPI summary row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface border border-border-hairline rounded-xl p-6">
          <p className="text-xs text-ink-muted mb-2">{t.yourScore}</p>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-3xl font-bold font-data tabular-nums ${
                attempt.passed ? 'text-emerald-brand' : 'text-crimson-brand'
              }`}
            >
              {attempt.score}%
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                attempt.passed ? 'text-emerald-brand' : 'text-crimson-brand'
              }`}
            >
              {attempt.passed ? (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{attempt.passed ? t.passedLabel : t.needsReviewLabel}</span>
            </span>
          </div>
        </div>

        <div className="bg-surface border border-border-hairline rounded-xl p-6">
          <p className="text-xs text-ink-muted mb-2">{t.correctAnswers}</p>
          <span className="text-3xl font-bold font-data tabular-nums text-ink">
            {attempt.correctCount} / {attempt.totalQuestions}
          </span>
        </div>

        <div className="bg-surface border border-border-hairline rounded-xl p-6">
          <p className="text-xs text-ink-muted mb-2">{t.timeSpent}</p>
          <span className="text-3xl font-bold font-data tabular-nums text-ink">
            {formatDuration(attempt.timeSpentSeconds)}
          </span>
        </div>
      </div>

      {/* AI breakdown & topic mastery */}
      <section className="bg-surface border border-border-hairline rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">{t.aiBreakdownTitle}</h2>
          <button
            type="button"
            disabled={loadingAi}
            onClick={requestAiFeedback}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy bg-surface-muted hover:bg-border-hairline rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingAi ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{loadingAi ? t.generatingAiFeedback : t.regenerateFeedback}</span>
          </button>
        </div>

        {loadingAi && !aiFeedback ? (
          <p className="text-sm text-ink-secondary">{t.generatingAiFeedback}</p>
        ) : aiError ? (
          <p className="text-sm text-crimson-brand">{aiError}</p>
        ) : (
          <p className="text-sm text-ink leading-relaxed whitespace-pre-line">
            {aiFeedback || '—'}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-border-hairline">
          <div>
            <h3 className="text-xs font-semibold text-emerald-brand mb-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{t.masteredTopics}</span>
            </h3>
            {attempt.masteredTopics.length > 0 ? (
              <p className="text-sm text-ink leading-relaxed">
                {attempt.masteredTopics.join(' · ')}
              </p>
            ) : (
              <p className="text-sm text-ink-muted">{t.noneYet}</p>
            )}
          </div>
          <div>
            <h3 className="text-xs font-semibold text-crimson-brand mb-2 flex items-center gap-1.5">
              <XCircle className="w-4 h-4" aria-hidden="true" />
              <span>{t.reviewTopics}</span>
            </h3>
            {attempt.reviewTopics.length > 0 ? (
              <p className="text-sm text-ink leading-relaxed">
                {attempt.reviewTopics.join(' · ')}
              </p>
            ) : (
              <p className="text-sm text-ink-muted">{t.noneYet}</p>
            )}
          </div>
        </div>
      </section>

      {/* Answer review list */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-ink">{t.answerReviewTitle}</h2>
        <div className="space-y-3">
          {attempt.answers.map((ans, idx) => {
            const fullQ = questionMap.get(ans.questionId);
            const selectedText =
              ans.selectedIndex >= 0 && fullQ?.options[ans.selectedIndex]
                ? fullQ.options[ans.selectedIndex]
                : ans.selectedIndex < 0
                ? t.notAnswered
                : `${idx + 1}: #${ans.selectedIndex + 1}`;
            const correctText =
              fullQ?.options[ans.correctIndex] || `#${ans.correctIndex + 1}`;

            return (
              <article
                key={`${ans.questionId}_${idx}`}
                className="bg-surface border border-border-hairline rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-ink-muted tabular-nums">
                    {t.questionOf} {idx + 1} · {ans.topic} · {t.typeLabels[ans.type]}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      ans.isCorrect ? 'text-emerald-brand' : 'text-crimson-brand'
                    }`}
                  >
                    {ans.isCorrect ? (
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{ans.isCorrect ? (lang === 'ar' ? 'إجابة صحيحة' : 'Correct') : (lang === 'ar' ? 'إجابة خاطئة' : 'Incorrect')}</span>
                  </span>
                </div>

                <p className="text-sm sm:text-base font-medium text-ink leading-relaxed">
                  {ans.prompt}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm pt-1">
                  <div
                    className={`px-3.5 py-2.5 rounded-lg border ${
                      ans.isCorrect
                        ? 'bg-emerald-soft border-emerald-border text-emerald-ink'
                        : 'bg-crimson-soft border-crimson-border text-crimson-ink'
                    }`}
                  >
                    <span className="font-semibold">{t.yourAnswer}: </span>
                    <span>{selectedText}</span>
                  </div>
                  {!ans.isCorrect && (
                    <div className="px-3.5 py-2.5 rounded-lg border bg-emerald-soft border-emerald-border text-emerald-ink">
                      <span className="font-semibold">{t.correctAnswerLabel}: </span>
                      <span>{correctText}</span>
                    </div>
                  )}
                </div>

                {fullQ?.explanation && (
                  <p className="text-xs sm:text-sm text-ink-secondary bg-canvas border border-border-hairline rounded-lg px-3.5 py-2.5 leading-relaxed">
                    <strong className="text-ink">{t.explanationLabel}: </strong>
                    {fullQ.explanation}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

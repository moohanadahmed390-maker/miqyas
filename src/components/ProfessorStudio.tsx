import React, { useEffect, useRef, useState } from 'react';
import { Upload, RefreshCw, Trash2, Plus, CheckCircle2, Users, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  normalizeSection,
  type Difficulty,
  type DraftQuestion,
  type Language,
  type QuestionType,
} from '../types';
import type { Translations } from '../i18n';
import { fetchStudentSectionsApi, generateFromPdfApi, regenerateQuestionApi } from '../lib/api';
import { ClickToLoadImage } from './ClickToLoadImage';

function makeTempId(): string {
  return `dq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

interface ProfessorStudioProps {
  t: Translations;
  lang: Language;
  onSaveExam: (payload: {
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
  }) => Promise<void>;
}

export function ProfessorStudio({ t, lang, onSaveExam }: ProfessorStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [lectureText, setLectureText] = useState('');
  const [courseName, setCourseName] = useState('');
  const [sectionTitle, setSectionTitle] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [questionCount, setQuestionCount] = useState(10);
  const [mcqRatio, setMcqRatio] = useState(70);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [examLang, setExamLang] = useState<Language>(lang);
  const [durationMinutes, setDurationMinutes] = useState(20);

  const [availableSections, setAvailableSections] = useState<string[]>([]);
  const [targetMode, setTargetMode] = useState<'all' | 'specific'>('all');
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [customSectionInput, setCustomSectionInput] = useState('');

  useEffect(() => {
    let mounted = true;
    void fetchStudentSectionsApi()
      .then((list) => {
        if (mounted) setAvailableSections(list);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  function mergeSectionItems(base: string[], rawInput: string): string[] {
    const parts = rawInput
      .split(/[,،;؛\n]+/)
      .map((s) => s.trim().replace(/\s+/g, ' ').slice(0, FIELD_LIMITS.section.max))
      .filter(Boolean);
    const seen = new Set(base.map((s) => normalizeSection(s)));
    const next = [...base];
    for (const part of parts) {
      const norm = normalizeSection(part);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      next.push(part);
    }
    return next.slice(0, 30);
  }

  function handleAddCustomSections() {
    if (!customSectionInput.trim()) return;
    setSelectedSections((prev) => mergeSectionItems(prev, customSectionInput));
    setCustomSectionInput('');
  }

  function handleToggleSectionChip(sec: string) {
    const norm = normalizeSection(sec);
    setSelectedSections((prev) => {
      const exists = prev.some((item) => normalizeSection(item) === norm);
      if (exists) return prev.filter((item) => normalizeSection(item) !== norm);
      return [...prev, sec];
    });
  }

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenId, setRegenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [draftSummary, setDraftSummary] = useState('');
  const [draftTopics, setDraftTopics] = useState<string[]>([]);
  const [sourceFileName, setSourceFileName] = useState('');
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!courseName.trim() || !sectionTitle.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال اسم المقرر وعنوان السكشن.' : 'Please enter both course name and section title.');
      return;
    }
    if (!pdfFile && lectureText.trim().length < 40) {
      setError(
        lang === 'ar'
          ? 'يرجى رفع ملف PDF أو لصق نص المحاضرة (40 حرفاً على الأقل).'
          : 'Please upload a PDF file or paste at least 40 characters of lecture notes.',
      );
      return;
    }

    setGenerating(true);
    try {
      const formData = new FormData();
      if (pdfFile) formData.append('pdf', pdfFile);
      formData.append('courseName', courseName.trim());
      formData.append('sectionTitle', sectionTitle.trim());
      formData.append('lectureText', lectureText.trim());
      formData.append('questionCount', String(questionCount));
      formData.append('mcqRatio', String(mcqRatio));
      formData.append('difficulty', difficulty);
      formData.append('language', examLang);

      const data = await generateFromPdfApi(formData);

      if (!examTitle.trim() && data.title) {
        setExamTitle(data.title);
      }
      setDraftSummary(data.summary || '');
      setDraftTopics(data.topics || []);
      setSourceFileName(data.sourceFileName || pdfFile?.name || 'Lecture Notes');
      setQuestions(
        (data.questions || []).map((q) => ({
          ...q,
          tempId: makeTempId(),
        })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  }

  function updateQuestion(tempId: string, patch: Partial<DraftQuestion>) {
    setQuestions((prev) =>
      prev.map((q) => (q.tempId === tempId ? { ...q, ...patch } : q)),
    );
  }

  function updateOption(tempId: string, optIndex: number, text: string) {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.tempId !== tempId) return q;
        const nextOpts = [...q.options];
        nextOpts[optIndex] = text;
        return { ...q, options: nextOpts };
      }),
    );
  }

  function switchQuestionType(tempId: string, nextType: QuestionType) {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.tempId !== tempId || q.type === nextType) return q;
        if (nextType === 'true_false') {
          return {
            ...q,
            type: 'true_false',
            options: examLang === 'ar' ? [t.trueOption, t.falseOption] : ['True', 'False'],
            correctIndex: 0,
          };
        }
        return {
          ...q,
          type: 'mcq',
          options: examLang === 'ar' ? ['خيار أ', 'خيار ب', 'خيار ج', 'خيار د'] : ['Option A', 'Option B', 'Option C', 'Option D'],
          correctIndex: 0,
        };
      }),
    );
  }

  async function handleRegenerateOne(q: DraftQuestion) {
    setRegenId(q.tempId);
    setError(null);
    try {
      const data = await regenerateQuestionApi({
        courseName: courseName.trim(),
        sectionTitle: sectionTitle.trim(),
        topic: q.topic,
        currentPrompt: q.prompt,
        sourceSummary: draftSummary,
        type: q.type,
        difficulty: q.difficulty,
        language: examLang,
      });
      updateQuestion(q.tempId, data.question);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Regeneration failed');
    } finally {
      setRegenId(null);
    }
  }

  function addManualQuestion(type: QuestionType) {
    const newQ: DraftQuestion = {
      tempId: makeTempId(),
      type,
      prompt: '',
      options:
        type === 'true_false'
          ? examLang === 'ar'
            ? ['صحيح', 'خطأ']
            : ['True', 'False']
          : examLang === 'ar'
          ? ['', '', '', '']
          : ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
      topic: draftTopics[0] || sectionTitle.trim() || (examLang === 'ar' ? 'مفهوم أساسي' : 'Core Concept'),
      difficulty,
    };
    setQuestions((prev) => [...prev, newQ]);
  }

  function deleteQuestion(tempId: string) {
    setQuestions((prev) => prev.filter((q) => q.tempId !== tempId));
  }

  async function handlePersist(status: 'draft' | 'published') {
    setError(null);
    setSuccessMsg(null);
    const valid = questions.filter((q) => q.prompt.trim().length >= 4 && q.options.every((o) => o.trim().length > 0));
    if (valid.length === 0) {
      setError(
        lang === 'ar'
          ? 'تأكد من وجود سؤال واحد مكتمل النص والخيارات على الأقل.'
          : 'Please ensure at least one question has a complete prompt and all options filled.',
      );
      return;
    }

    const finalTargets =
      targetMode === 'specific' ? mergeSectionItems(selectedSections, customSectionInput) : [];
    if (targetMode === 'specific' && finalTargets.length === 0) {
      setError(
        lang === 'ar'
          ? 'يرجى تحديد سيكشن واحد على الأقل أو اختيار "كل السكاشن".'
          : 'Please specify at least one section or choose "All Sections".',
      );
      return;
    }

    setSaving(true);
    try {
      const normalized = valid.map((q) => ({
        ...q,
        explanation: q.explanation.trim() || (examLang === 'ar' ? 'مستمد من مادة المحاضرة.' : 'Grounded in the lecture material.'),
      }));
      const derivedTopics = Array.from(new Set([...draftTopics, ...normalized.map((q) => q.topic.trim()).filter(Boolean)]));

      await onSaveExam({
        title: (examTitle.trim() || `${courseName.trim()} — ${sectionTitle.trim()}`).slice(0, FIELD_LIMITS.examTitle.max),
        courseName: courseName.trim().slice(0, FIELD_LIMITS.courseName.max),
        sectionTitle: sectionTitle.trim().slice(0, FIELD_LIMITS.sectionTitle.max),
        language: examLang,
        difficulty,
        durationMinutes,
        status,
        mcqRatio,
        topics: derivedTopics,
        targetSections: finalTargets,
        sourceFileName: sourceFileName || pdfFile?.name || 'Lecture Notes',
        sourceSummary: draftSummary,
        questions: normalized,
      });

      setSuccessMsg(
        status === 'published'
          ? lang === 'ar'
            ? 'تم نشر الاختبار بنجاح للسكاشن المحددة.'
            : 'Exam published for the selected sections.'
          : lang === 'ar'
          ? 'تم حفظ الاختبار كمسودة.'
          : 'Exam saved as a draft.',
      );
      setQuestions([]);
      setPdfFile(null);
      setLectureText('');
      setDraftSummary('');
      setDraftTopics([]);
      setExamTitle('');
      setTargetMode('all');
      setSelectedSections([]);
      setCustomSectionInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Studio editorial header strip */}
      <div className="bg-surface border border-border-hairline rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-center gap-2">
          <h1 className="text-2xl font-bold text-ink">{t.studioHeading}</h1>
          <p className="text-sm text-ink-secondary leading-relaxed max-w-2xl">{t.studioSub}</p>
        </div>
        <div className="lg:col-span-4 relative min-h-[148px] bg-surface-muted">
          <ClickToLoadImage
            src="/src/assets/images/pdf_studio_banner_1797849964394.jpg"
            alt={lang === 'ar' ? 'أوراق محاضرات جامعية' : 'University lecture notes desk'}
            lang={lang}
          />
        </div>
      </div>

      {/* Upload & Config form */}
      <form onSubmit={handleGenerate} className="bg-surface border border-border-hairline rounded-xl p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="st-course" className="block text-sm font-medium text-ink mb-1.5">
              {t.courseNameLabel}
            </label>
            <input
              id="st-course"
              type="text"
              required
              maxLength={FIELD_LIMITS.courseName.max}
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: قواعد البيانات (CS301)' : 'e.g. Database Systems (CS301)'}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>
          <div>
            <label htmlFor="st-section" className="block text-sm font-medium text-ink mb-1.5">
              {t.sectionTitleLabel}
            </label>
            <input
              id="st-section"
              type="text"
              required
              maxLength={FIELD_LIMITS.sectionTitle.max}
              value={sectionTitle}
              onChange={(e) => setSectionTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: السكشن ٣ — التطبيع' : 'e.g. Section 3 — Normalization'}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>
          <div>
            <label htmlFor="st-title" className="block text-sm font-medium text-ink mb-1.5">
              {t.examTitleLabel}
            </label>
            <input
              id="st-title"
              type="text"
              maxLength={FIELD_LIMITS.examTitle.max}
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>
        </div>

        {/* Target Student Sections Picker */}
        <div className="bg-canvas border border-border-hairline rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Users className="w-4 h-4 text-navy" aria-hidden="true" />
                <span>{lang === 'ar' ? 'السكاشن المستهدفة بالاختبار' : 'Target Student Sections'}</span>
              </div>
              <p className="text-xs text-ink-muted">
                {lang === 'ar'
                  ? 'اختر ما إذا كان الاختبار متاحاً لجميع الطلاب أو لطلاب سكاشن محددة فقط.'
                  : 'Choose whether this exam is visible to all students or only specific sections.'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-surface border border-border-hairline rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setTargetMode('all')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  targetMode === 'all' ? 'bg-navy text-on-navy' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {lang === 'ar' ? 'كل السكاشن' : 'All Sections'}
              </button>
              <button
                type="button"
                onClick={() => setTargetMode('specific')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  targetMode === 'specific' ? 'bg-navy text-on-navy' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {lang === 'ar' ? 'سكاشن محددة' : 'Specific Sections'}
              </button>
            </div>
          </div>

          {targetMode === 'specific' && (
            <div className="space-y-3 pt-2 border-t border-border-hairline">
              {availableSections.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-ink-secondary">
                    {lang === 'ar' ? 'السكاشن المسجلة حالياً:' : 'Registered student sections:'}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {availableSections.map((sec) => {
                      const active = selectedSections.some(
                        (s) => normalizeSection(s) === normalizeSection(sec),
                      );
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => handleToggleSectionChip(sec)}
                          className={`px-3 py-1.5 text-xs font-data font-semibold rounded-lg border transition-colors ${
                            active
                              ? 'bg-navy text-on-navy border-navy'
                              : 'bg-surface text-ink-secondary border-border-strong hover:border-navy hover:text-navy'
                          }`}
                        >
                          {lang === 'ar' ? `سيكشن ${sec}` : `Sec ${sec}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customSectionInput}
                  onChange={(e) => setCustomSectionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSections();
                    }
                  }}
                  placeholder={
                    lang === 'ar'
                      ? 'أدخل رقم السيكشن أو أكثر مفصولين بفاصلة (مثال: 11, 12)'
                      : 'Type section numbers separated by commas (e.g. 11, 12)'
                  }
                  className="flex-1 px-3.5 py-2 text-sm font-data bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSections}
                  className="px-4 py-2 text-xs font-semibold text-navy bg-navy-soft hover:bg-border-hairline rounded-lg whitespace-nowrap shrink-0"
                >
                  {lang === 'ar' ? 'إضافة السيكشن' : 'Add Section'}
                </button>
              </div>

              {selectedSections.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-ink-muted font-medium">
                    {lang === 'ar' ? 'المحدد لهذا الاختبار:' : 'Targeted:'}
                  </span>
                  {selectedSections.map((sec) => (
                    <span
                      key={sec}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-soft border border-emerald-border text-emerald-brand font-data font-semibold"
                    >
                      <span>{lang === 'ar' ? `سيكشن ${sec}` : `Sec ${sec}`}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleSectionChip(sec)}
                        aria-label={lang === 'ar' ? `إزالة سيكشن ${sec}` : `Remove section ${sec}`}
                        className="hover:opacity-75"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-amber-brand">
                  {lang === 'ar'
                    ? 'لم يتم اختيار أي سيكشن بعد — لن يُحفظ الاختبار حتى تختار سيكشناً واحداً على الأقل.'
                    : 'No sections selected yet — select or add at least one section before saving.'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* File dropzone */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-ink">{t.uploadPdfLabel}</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full border border-dashed border-border-strong hover:border-navy bg-canvas hover:bg-surface-muted rounded-xl p-6 text-center transition-colors flex flex-col items-center gap-2"
          >
            <Upload className="w-6 h-6 text-navy" aria-hidden="true" />
            <span className="text-sm font-semibold text-ink">
              {pdfFile ? pdfFile.name : t.uploadPdfLabel}
            </span>
            <span className="text-xs text-ink-muted">{t.uploadPdfHint}</span>
          </button>
        </div>

        <div>
          <label htmlFor="st-text" className="block text-sm font-medium text-ink mb-1.5">
            {t.orPasteText}
          </label>
          <textarea
            id="st-text"
            rows={4}
            value={lectureText}
            onChange={(e) => setLectureText(e.target.value)}
            placeholder={t.pasteTextPlaceholder}
            className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
          />
        </div>

        {/* Generation controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2 border-t border-border-hairline">
          <div>
            <label htmlFor="st-qcount" className="block text-xs font-medium text-ink-secondary mb-1.5">
              {t.questionCountLabel}: <strong className="text-ink font-data">{questionCount}</strong>
            </label>
            <input
              id="st-qcount"
              type="range"
              min={4}
              max={25}
              step={1}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full accent-navy"
            />
          </div>

          <div>
            <label htmlFor="st-ratio" className="block text-xs font-medium text-ink-secondary mb-1.5">
              {t.mcqRatioLabel}: <strong className="text-ink font-data">{mcqRatio}%</strong> · {t.tfRatioLabel}:{' '}
              <strong className="text-ink font-data">{100 - mcqRatio}%</strong>
            </label>
            <input
              id="st-ratio"
              type="range"
              min={0}
              max={100}
              step={10}
              value={mcqRatio}
              onChange={(e) => setMcqRatio(Number(e.target.value))}
              className="w-full accent-navy"
            />
          </div>

          <div>
            <label htmlFor="st-diff" className="block text-xs font-medium text-ink-secondary mb-1.5">
              {t.difficultyLabel}
            </label>
            <select
              id="st-diff"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              className="w-full px-3 py-2 text-sm bg-surface border border-border-strong rounded-lg"
            >
              <option value="easy">{t.difficultyLabels.easy}</option>
              <option value="medium">{t.difficultyLabels.medium}</option>
              <option value="hard">{t.difficultyLabels.hard}</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="st-lang" className="block text-xs font-medium text-ink-secondary mb-1.5">
                {t.examLangLabel}
              </label>
              <select
                id="st-lang"
                value={examLang}
                onChange={(e) => setExamLang(e.target.value as Language)}
                className="w-full px-2.5 py-2 text-sm bg-surface border border-border-strong rounded-lg"
              >
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
            </div>
            <div>
              <label htmlFor="st-dur" className="block text-xs font-medium text-ink-secondary mb-1.5">
                {t.durationLabel}
              </label>
              <input
                id="st-dur"
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 20)}
                className="w-full px-2.5 py-2 text-sm font-data bg-surface border border-border-strong rounded-lg"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="text-sm text-crimson-brand bg-crimson-soft border border-crimson-border rounded-lg px-4 py-3">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 text-sm text-emerald-brand bg-emerald-soft border border-emerald-border rounded-lg px-4 py-3">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={generating}
            className="px-6 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
          >
            {generating ? t.generating : t.generateQuestions}
          </button>

          {questions.length === 0 && (
            <>
              <button
                type="button"
                onClick={() => addManualQuestion('mcq')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-navy bg-surface-muted hover:bg-border-hairline rounded-lg"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{t.addQuestion} ({t.typeLabels.mcq})</span>
              </button>
              <button
                type="button"
                onClick={() => addManualQuestion('true_false')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-navy bg-surface-muted hover:bg-border-hairline rounded-lg"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{t.addQuestion} ({t.typeLabels.true_false})</span>
              </button>
            </>
          )}
        </div>
      </form>

      {/* Review & Edit generated questions */}
      {questions.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-ink">
                {t.reviewDraftHeading} ({questions.length})
              </h2>
              <p className="text-sm text-ink-secondary">{t.reviewDraftSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => addManualQuestion('mcq')}
                className="px-3 py-2 text-xs font-medium text-navy bg-surface border border-border-strong rounded-lg hover:bg-surface-muted"
              >
                + {t.typeLabels.mcq}
              </button>
              <button
                type="button"
                onClick={() => addManualQuestion('true_false')}
                className="px-3 py-2 text-xs font-medium text-navy bg-surface border border-border-strong rounded-lg hover:bg-surface-muted"
              >
                + {t.typeLabels.true_false}
              </button>
            </div>
          </div>

          {draftSummary && (
            <div className="bg-surface border border-border-hairline rounded-xl p-5 text-sm text-ink-secondary leading-relaxed">
              <strong className="text-ink">{sourceFileName}: </strong>
              {draftSummary}
            </div>
          )}

          <div className="space-y-4">
            {questions.map((q, idx) => {
              const isBusy = regenId === q.tempId;
              return (
                <article key={q.tempId} className="bg-surface border border-border-hairline rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-hairline">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-bold text-navy font-data">
                        {t.questionOf} {idx + 1}
                      </span>
                      <select
                        value={q.type}
                        onChange={(e) => switchQuestionType(q.tempId, e.target.value as QuestionType)}
                        className="px-2.5 py-1 text-xs bg-canvas border border-border-hairline rounded-md"
                      >
                        <option value="mcq">{t.typeLabels.mcq}</option>
                        <option value="true_false">{t.typeLabels.true_false}</option>
                      </select>
                      <select
                        value={q.difficulty}
                        onChange={(e) => updateQuestion(q.tempId, { difficulty: e.target.value as Difficulty })}
                        className="px-2.5 py-1 text-xs bg-canvas border border-border-hairline rounded-md"
                      >
                        <option value="easy">{t.difficultyLabels.easy}</option>
                        <option value="medium">{t.difficultyLabels.medium}</option>
                        <option value="hard">{t.difficultyLabels.hard}</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRegenerateOne(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy bg-surface-muted hover:bg-border-hairline rounded-lg disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                        <span>{isBusy ? t.regenerating : t.regenerateBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteQuestion(q.tempId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-crimson-brand hover:bg-crimson-soft rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.deleteBtn}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-ink-muted mb-1">{t.promptLabel}</label>
                    <textarea
                      rows={2}
                      maxLength={FIELD_LIMITS.questionPrompt.max}
                      value={q.prompt}
                      onChange={(e) => updateQuestion(q.tempId, { prompt: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
                    />
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-ink-muted">{t.optionsLabel}</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const isRight = q.correctIndex === optIdx;
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2.5 p-2 rounded-lg border ${
                              isRight ? 'bg-emerald-soft border-emerald-brand' : 'bg-canvas border-border-hairline'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`correct_${q.tempId}`}
                              checked={isRight}
                              onChange={() => updateQuestion(q.tempId, { correctIndex: optIdx })}
                              className="accent-emerald-brand shrink-0"
                              aria-label={`${t.correctAnswerLabel} ${optIdx + 1}`}
                            />
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.optionText.max}
                              value={opt}
                              readOnly={q.type === 'true_false'}
                              onChange={(e) => updateOption(q.tempId, optIdx, e.target.value)}
                              className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">{t.topicLabel}</label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.topic.max}
                        value={q.topic}
                        onChange={(e) => updateQuestion(q.tempId, { topic: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-surface border border-border-strong rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-ink-muted mb-1">{t.explanationLabel}</label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.explanation.max}
                        value={q.explanation}
                        onChange={(e) => updateQuestion(q.tempId, { explanation: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-surface border border-border-strong rounded-lg"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handlePersist('draft')}
              className="px-5 py-2.5 text-sm font-medium text-navy bg-surface border border-border-strong hover:bg-surface-muted rounded-lg disabled:opacity-60"
            >
              {t.saveDraft}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handlePersist('published')}
              className="px-6 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg disabled:opacity-60"
            >
              {saving ? t.saving : t.publishNow}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

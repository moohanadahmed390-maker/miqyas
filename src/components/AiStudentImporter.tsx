import React, { useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Upload,
  Trash2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Loader2,
  UserCheck,
} from 'lucide-react';
import type { Language } from '../types';
import { bulkImportStudentsApi, parseStudentsPdfApi } from '../lib/api';

interface AiStudentImporterProps {
  lang: Language;
  onImported: () => Promise<void>;
}

interface ReviewRow {
  tempId: string;
  selected: boolean;
  code: string;
  fullName: string;
  section: string;
  academicGroup: string;
  email: string;
  alreadyExists: boolean;
}

function makeTempRowId(idx: number) {
  return `row_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

export function AiStudentImporter({ lang, onImported }: AiStudentImporterProps) {
  const isAr = lang === 'ar';
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [expanded, setExpanded] = useState(true);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [rosterText, setRosterText] = useState('');
  const [defaultSection, setDefaultSection] = useState('');
  const [defaultGroup, setDefaultGroup] = useState('');

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiNotes, setAiNotes] = useState('');
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [importSummary, setImportSummary] = useState<{
    createdCount: number;
    skippedCount: number;
    invalidCount: number;
  } | null>(null);

  const selectedRows = useMemo(
    () => rows.filter((r) => r.selected && !r.alreadyExists),
    [rows],
  );
  const missingSectionCount = useMemo(
    () => selectedRows.filter((r) => r.section.trim().length === 0).length,
    [selectedRows],
  );
  const duplicateCount = useMemo(
    () => rows.filter((r) => r.alreadyExists).length,
    [rows],
  );

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setImportSummary(null);

    if (!pdfFile && rosterText.trim().length < 10) {
      setError(
        isAr
          ? 'يرجى رفع ملف PDF يحتوي على بيانات الطلبة أو لصق القائمة نصياً.'
          : 'Please upload a PDF file or paste the student roster text.',
      );
      return;
    }

    setParsing(true);
    try {
      const formData = new FormData();
      if (pdfFile) formData.append('pdf', pdfFile);
      formData.append('rosterText', rosterText.trim());
      formData.append('defaultSection', defaultSection.trim());
      formData.append('defaultGroup', defaultGroup.trim());

      const data = await parseStudentsPdfApi(formData);
      setAiNotes(data.notes || '');
      setRows(
        data.students.map((s, idx) => ({
          tempId: makeTempRowId(idx),
          selected: !s.alreadyExists,
          code: s.code,
          fullName: s.fullName,
          section: s.section || defaultSection.trim(),
          academicGroup: s.academicGroup || defaultGroup.trim(),
          email: s.email || '',
          alreadyExists: Boolean(s.alreadyExists),
        })),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'تعذر تحليل الملف بالذكاء الاصطناعي.'
          : 'Failed to parse student PDF.',
      );
    } finally {
      setParsing(false);
    }
  }

  function updateRow(tempId: string, patch: Partial<ReviewRow>) {
    setRows((prev) => prev.map((r) => (r.tempId === tempId ? { ...r, ...patch } : r)));
  }

  function removeRow(tempId: string) {
    setRows((prev) => prev.filter((r) => r.tempId !== tempId));
  }

  function applyDefaultSectionToMissing() {
    const val = defaultSection.trim();
    if (!val) return;
    setRows((prev) => prev.map((r) => (r.section.trim() ? r : { ...r, section: val })));
  }

  function toggleAllSelectable(checked: boolean) {
    setRows((prev) => prev.map((r) => (r.alreadyExists ? r : { ...r, selected: checked })));
  }

  async function handleConfirmImport() {
    setError(null);
    setImportSummary(null);

    if (selectedRows.length === 0) {
      setError(isAr ? 'لا يوجد طلاب جدد محددون للإضافة.' : 'No new students selected to import.');
      return;
    }
    if (missingSectionCount > 0) {
      setError(
        isAr
          ? `يوجد ${missingSectionCount} طالب بدون سيكشن. أدخل السيكشن لكل طالب أو استخدم "السيكشن الافتراضي".`
          : `${missingSectionCount} selected student(s) are missing a section.`,
      );
      return;
    }

    setImporting(true);
    try {
      const res = await bulkImportStudentsApi(
        selectedRows.map((r) => ({
          code: r.code.trim(),
          fullName: r.fullName.trim(),
          section: r.section.trim(),
          academicGroup: r.academicGroup.trim(),
          email: r.email.trim(),
        })),
      );
      setImportSummary({
        createdCount: res.createdCount,
        skippedCount: res.skippedCount,
        invalidCount: res.invalidCount,
      });
      setRows([]);
      setPdfFile(null);
      setRosterText('');
      setAiNotes('');
      await onImported();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'تعذر استيراد حسابات الطلبة.'
          : 'Failed importing student accounts.',
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <section className="bg-surface border border-border-hairline rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-base font-bold text-ink">
            <Sparkles className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />
            <span>
              {isAr
                ? 'الإضافة الذكية للطلبة من ملف PDF (بالذكاء الاصطناعي)'
                : 'Smart AI Student Import from PDF'}
            </span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            {isAr
              ? 'ارفع كشف الطلبة بصيغة PDF لاستخراجهم تلقائياً. تكون كلمة السر المبدئية مطابقة لكود كل طالب، ويُطلب من الطالب تغييرها عند أول دخول.'
              : 'Upload a student roster PDF to extract accounts automatically. Initial password equals the student code and must be changed on first sign-in.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink-secondary bg-canvas border border-border-hairline hover:bg-surface-muted rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {expanded ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
          <span>{expanded ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'عرض الخانة الذكية' : 'Open Importer')}</span>
        </button>
      </div>

      {expanded && (
        <div className="pt-4 border-t border-border-hairline space-y-5">
          <form onSubmit={handleExtract} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ai-def-sec" className="block text-xs font-medium text-ink mb-1.5">
                  {isAr ? 'سيكشن افتراضي (يُستخدم إذا لم يوجد في الملف)' : 'Default Section (fallback if absent in PDF)'}
                </label>
                <input
                  id="ai-def-sec"
                  type="text"
                  maxLength={40}
                  value={defaultSection}
                  onChange={(e) => setDefaultSection(e.target.value)}
                  placeholder={isAr ? 'مثال: 11' : 'e.g. 11'}
                  className="w-full px-3.5 py-2 text-sm font-data bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </div>

              <div>
                <label htmlFor="ai-def-grp" className="block text-xs font-medium text-ink mb-1.5">
                  {isAr ? 'الفرقة / البرنامج الافتراضي (اختياري)' : 'Default Group / Program (optional)'}
                </label>
                <input
                  id="ai-def-grp"
                  type="text"
                  maxLength={80}
                  value={defaultGroup}
                  onChange={(e) => setDefaultGroup(e.target.value)}
                  placeholder={isAr ? 'مثال: الفرقة الثالثة - برنامج AI' : 'e.g. Year 3 - AI Program'}
                  className="w-full px-3.5 py-2 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </div>
            </div>

            <div>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  setPdfFile(e.target.files?.[0] || null);
                  setError(null);
                  setImportSummary(null);
                }}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full border border-dashed border-border-strong hover:border-navy bg-canvas hover:bg-surface-muted rounded-xl p-5 text-center transition-colors flex flex-col items-center gap-1.5"
              >
                <Upload className="w-5 h-5 text-navy" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">
                  {pdfFile
                    ? pdfFile.name
                    : isAr
                    ? 'اضغط لاختيار ملف PDF يحتوي على بيانات الطلبة'
                    : 'Click to upload a student roster PDF'}
                </span>
                <span className="text-xs text-ink-muted">
                  {isAr
                    ? 'يدعم الجداول العربية والإنجليزية حتى 15 ميجابايت — يمكنك المراجعة والتعديل قبل الإضافة'
                    : 'Supports Arabic & English tables up to 15 MB — review and edit before importing'}
                </span>
              </button>
            </div>

            <div>
              <label htmlFor="ai-roster-text" className="block text-xs font-medium text-ink-secondary mb-1.5">
                {isAr ? 'أو الصق قائمة الطلبة نصياً (اختياري)' : 'Or paste student list text (optional)'}
              </label>
              <textarea
                id="ai-roster-text"
                rows={2}
                value={rosterText}
                onChange={(e) => setRosterText(e.target.value)}
                placeholder={
                  isAr
                    ? 'مثال: 20261001 - محمد أحمد علي - سيكشن 11'
                    : 'e.g. 20261001 - Mohamed Ahmed Ali - Section 11'
                }
                className="w-full px-3.5 py-2 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={parsing}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
              >
                {parsing ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {parsing
                    ? isAr
                      ? 'جارٍ قراءة الملف بالذكاء الاصطناعي...'
                      : 'Extracting students with AI...'
                    : isAr
                    ? 'استخراج بيانات الطلبة بالذكاء الاصطناعي'
                    : 'Extract Students with AI'}
                </span>
              </button>
            </div>
          </form>

          {error && (
            <div className="flex items-start gap-2 text-sm text-crimson-brand bg-crimson-soft border border-crimson-border rounded-lg px-4 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {importSummary && (
            <div className="flex items-start gap-2.5 text-sm text-emerald-brand bg-emerald-soft border border-emerald-border rounded-lg px-4 py-3">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {isAr
                    ? `تمت إضافة ${importSummary.createdCount} حساب طالب بنجاح.`
                    : `Successfully imported ${importSummary.createdCount} student account(s).`}
                </p>
                <p className="text-xs opacity-90">
                  {isAr
                    ? `كلمة السر المبدئية لكل طالب هي نفس كوده الجامعي، وسيُطلب منهم تغييرها عند أول دخول.${
                        importSummary.skippedCount > 0 ? ` (تم تخطي ${importSummary.skippedCount} مسجل مسبقاً)` : ''
                      }${importSummary.invalidCount > 0 ? ` (تم تجاهل ${importSummary.invalidCount} صف غير مكتمل)` : ''}`
                    : `Each student’s initial password matches their code and must be changed upon first login.${
                        importSummary.skippedCount > 0 ? ` (${importSummary.skippedCount} already existed)` : ''
                      }`}
                </p>
              </div>
            </div>
          )}

          {/* Review & Editable Extracted Students Table */}
          {rows.length > 0 && (
            <div className="border border-border-hairline rounded-xl overflow-hidden space-y-0">
              <div className="p-4 bg-canvas border-b border-border-hairline flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-ink">
                    <UserCheck className="w-4 h-4 text-emerald-brand" aria-hidden="true" />
                    <span>
                      {isAr
                        ? `مراجعة الطلبة المستخرجين (${rows.length}) — المحدد للإضافة: ${selectedRows.length}`
                        : `Review Extracted Students (${rows.length}) — Selected: ${selectedRows.length}`}
                    </span>
                  </div>
                  {aiNotes && <p className="text-xs text-ink-secondary">{aiNotes}</p>}
                  {duplicateCount > 0 && (
                    <p className="text-xs text-amber-brand">
                      {isAr
                        ? `يوجد ${duplicateCount} طالب مسجل مسبقاً وتم استبعاده تلقائياً.`
                        : `${duplicateCount} student(s) already exist and are unchecked.`}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {defaultSection.trim() && missingSectionCount > 0 && (
                    <button
                      type="button"
                      onClick={applyDefaultSectionToMissing}
                      className="px-3 py-1.5 text-xs font-medium text-navy bg-navy-soft hover:bg-border-hairline rounded-lg whitespace-nowrap"
                    >
                      {isAr
                        ? `تطبيق سيكشن (${defaultSection.trim()}) على الفارغ`
                        : `Fill missing with Sec ${defaultSection.trim()}`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleAllSelectable(true)}
                    className="px-2.5 py-1.5 text-xs text-ink-secondary bg-surface border border-border-hairline rounded-lg hover:bg-surface-muted"
                  >
                    {isAr ? 'تحديد الكل' : 'Select all'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRows([])}
                    className="px-2.5 py-1.5 text-xs text-ink-muted hover:text-crimson-brand"
                  >
                    {isAr ? 'إلغاء' : 'Clear'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-canvas sticky top-0 border-b border-border-hairline text-ink-secondary font-semibold">
                    <tr>
                      <th className="px-3 py-2.5 text-start w-10">#</th>
                      <th className="px-3 py-2.5 text-start">{isAr ? 'كود الطالب (= كلمة السر)' : 'Code (= Initial PW)'}</th>
                      <th className="px-3 py-2.5 text-start">{isAr ? 'الاسم الكامل' : 'Full Name'}</th>
                      <th className="px-3 py-2.5 text-start">{isAr ? 'السيكشن *' : 'Section *'}</th>
                      <th className="px-3 py-2.5 text-start">{isAr ? 'الفرقة / الشعبة' : 'Group'}</th>
                      <th className="px-3 py-2.5 text-start w-16">{isAr ? 'حذف' : 'Del'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-hairline">
                    {rows.map((r) => (
                      <tr
                        key={r.tempId}
                        className={r.alreadyExists ? 'bg-surface-muted/60 opacity-70' : 'hover:bg-canvas/50'}
                      >
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            disabled={r.alreadyExists}
                            checked={r.selected}
                            onChange={(e) => updateRow(r.tempId, { selected: e.target.checked })}
                            className="accent-navy"
                          />
                        </td>
                        <td className="px-3 py-2 min-w-[130px]">
                          <input
                            type="text"
                            disabled={r.alreadyExists}
                            value={r.code}
                            onChange={(e) => updateRow(r.tempId, { code: e.target.value })}
                            className="w-full px-2 py-1 font-data bg-surface border border-border-hairline rounded focus:outline-none focus:border-navy"
                          />
                        </td>
                        <td className="px-3 py-2 min-w-[180px]">
                          <input
                            type="text"
                            disabled={r.alreadyExists}
                            value={r.fullName}
                            onChange={(e) => updateRow(r.tempId, { fullName: e.target.value })}
                            className="w-full px-2 py-1 bg-surface border border-border-hairline rounded focus:outline-none focus:border-navy"
                          />
                          {r.alreadyExists && (
                            <span className="block text-[10px] text-amber-brand mt-0.5">
                              {isAr ? 'مسجل مسبقاً' : 'Already exists'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 min-w-[90px]">
                          <input
                            type="text"
                            disabled={r.alreadyExists}
                            value={r.section}
                            placeholder={isAr ? 'مطلوب' : 'Req'}
                            onChange={(e) => updateRow(r.tempId, { section: e.target.value })}
                            className={`w-full px-2 py-1 font-data bg-surface border rounded focus:outline-none ${
                              !r.alreadyExists && r.selected && !r.section.trim()
                                ? 'border-crimson-brand'
                                : 'border-border-hairline focus:border-navy'
                            }`}
                          />
                        </td>
                        <td className="px-3 py-2 min-w-[140px]">
                          <input
                            type="text"
                            disabled={r.alreadyExists}
                            value={r.academicGroup}
                            onChange={(e) => updateRow(r.tempId, { academicGroup: e.target.value })}
                            className="w-full px-2 py-1 bg-surface border border-border-hairline rounded focus:outline-none focus:border-navy"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => removeRow(r.tempId)}
                            aria-label={isAr ? 'إزالة الصف' : 'Remove row'}
                            className="p-1 text-crimson-brand hover:bg-crimson-soft rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 bg-canvas border-t border-border-hairline flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-ink-muted">
                  {isAr
                    ? 'تنبيه: كلمة السر المبدئية لكل طالب مضاف ستكون مطابقة لكوده، وسيُطلب منه تغييرها فور تسجيل الدخول.'
                    : 'Note: Each imported student will sign in with their code as initial password and must update it.'}
                </p>
                <button
                  type="button"
                  disabled={importing || selectedRows.length === 0 || missingSectionCount > 0}
                  onClick={() => void handleConfirmImport()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {importing ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {importing
                      ? isAr
                        ? 'جارٍ إنشاء الحسابات...'
                        : 'Creating accounts...'
                      : isAr
                      ? `إضافة ${selectedRows.length} طالب للموقع`
                      : `Import ${selectedRows.length} Student(s)`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

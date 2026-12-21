import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Trash2,
  KeyRound,
  CheckCircle2,
  Users,
  Palette,
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  RefreshCw,
} from 'lucide-react';
import type { ExamLock, Language, ManagedAccount } from '../types';
import {
  createAccount,
  deleteAccount,
  downloadBackupApi,
  fetchMaintenanceStatsApi,
  runCleanupApi,
  updateAccount,
  type MaintenanceStats,
} from '../lib/api';
import { THEME_PRESETS, type ThemeId } from '../lib/themes';
import { AiStudentImporter } from './AiStudentImporter';
import { LockedExamsPanel } from './LockedExamsPanel';

interface DesignerConsoleProps {
  lang: Language;
  accounts: ManagedAccount[];
  loading: boolean;
  locks: ExamLock[];
  locksLoading: boolean;
  activeTheme: ThemeId;
  onChangeTheme: (theme: ThemeId) => Promise<void>;
  onUnlockLock: (lockId: string) => Promise<void>;
  onRefreshLocks: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function DesignerConsole({
  lang,
  accounts,
  loading,
  locks,
  locksLoading,
  activeTheme,
  onChangeTheme,
  onUnlockLock,
  onRefreshLocks,
  onRefresh,
}: DesignerConsoleProps) {
  const isAr = lang === 'ar';
  const [savingTheme, setSavingTheme] = useState<ThemeId | null>(null);
  const [showThemes, setShowThemes] = useState(false);
  const [showMaintenance, setShowMaintenance] = useState(false);
  const [maintStats, setMaintStats] = useState<MaintenanceStats | null>(null);
  const [maintBusy, setMaintBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [accountsPage, setAccountsPage] = useState(1);
  const ACCOUNTS_PAGE_SIZE = 15;
  const currentPreset = useMemo(
    () => THEME_PRESETS.find((p) => p.id === activeTheme) || THEME_PRESETS[0],
    [activeTheme],
  );

  async function toggleMaintenancePanel() {
    const next = !showMaintenance;
    setShowMaintenance(next);
    if (next && !maintStats) {
      try {
        const data = await fetchMaintenanceStatsApi();
        setMaintStats(data.stats);
      } catch (err) {
        setError(err instanceof Error ? err.message : isAr ? 'تعذر تحميل حالة قاعدة البيانات.' : 'Failed loading stats.');
      }
    }
  }

  async function handleDownloadBackup() {
    setBackupBusy(true);
    setError(null);
    setNotice(null);
    try {
      await downloadBackupApi();
      setNotice(isAr ? 'تم تحميل النسخة الاحتياطية الآمنة بنجاح (بدون كلمات السر المشفرة).' : 'Safe JSON backup downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'تعذر تحميل النسخة الاحتياطية.' : 'Backup failed.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleRunCleanup() {
    setMaintBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runCleanupApi();
      setMaintStats(res.stats);
      const total =
        res.result.removedUnlockedLocks +
        res.result.removedOrphanLocks +
        res.result.removedOrphanQuestions +
        res.result.removedOldLogs +
        (res.result.removedRateBuckets || 0);
      setNotice(
        isAr
          ? `تم التنظيف بأمان: حُذف ${total} سجل مؤقت/قديم مع الحفاظ الكامل على ${res.result.preservedAccounts} حساب و${res.result.preservedExams} اختبار.`
          : `Cleanup complete: removed ${total} stale records while preserving ${res.result.preservedAccounts} accounts.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'فشل التنظيف.' : 'Cleanup failed.');
    } finally {
      setMaintBusy(false);
    }
  }

  async function handleSelectTheme(themeId: ThemeId) {
    if (themeId === activeTheme || savingTheme) return;
    setSavingTheme(themeId);
    setError(null);
    setNotice(null);
    try {
      await onChangeTheme(themeId);
      setNotice(
        isAr
          ? 'تم تطبيق التصميم اللوني الجديد على جميع صفحات المنصة.'
          : 'Site theme updated for all users.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'تعذر حفظ التصميم.' : 'Failed to save theme.');
    } finally {
      setSavingTheme(null);
    }
  }

  const [role, setRole] = useState<'ta' | 'student'>('ta');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [section, setSection] = useState('');
  const [academicGroup, setAcademicGroup] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filterRole, setFilterRole] = useState<'all' | 'ta' | 'student'>('all');
  const [search, setSearch] = useState('');

  const [editingAccount, setEditingAccount] = useState<ManagedAccount | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editSection, setEditSection] = useState('');
  const [editGroup, setEditGroup] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const taCount = useMemo(() => accounts.filter((a) => a.role === 'ta').length, [accounts]);
  const studentCount = useMemo(() => accounts.filter((a) => a.role === 'student').length, [accounts]);

  const visibleAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (filterRole !== 'all' && acc.role !== filterRole) return false;
      if (!q) return true;
      return (
        acc.fullName.toLowerCase().includes(q) ||
        acc.code.toLowerCase().includes(q) ||
        (acc.section || '').toLowerCase().includes(q) ||
        acc.academicGroup.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q)
      );
    });
  }, [accounts, filterRole, search]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (code.trim().length < 1) {
      setError(isAr ? 'يرجى إدخال الكود (رقم واحد على الأقل).' : 'Please enter a code (at least 1 character/digit).');
      return;
    }
    if (password.length < 4) {
      setError(isAr ? 'كلمة السر يجب ألا تقل عن 4 أحرف.' : 'Password must be at least 4 characters.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError(isAr ? 'يرجى إدخال الاسم الكامل.' : 'Please enter the full name.');
      return;
    }
    if (role === 'student' && section.trim().length < 1) {
      setError(isAr ? 'يرجى إدخال السيكشن الخاص بالطالب.' : 'Please enter the student section.');
      return;
    }

    setSubmitting(true);
    try {
      await createAccount({
        role,
        code: code.trim(),
        password,
        fullName: fullName.trim(),
        section: role === 'student' ? section.trim() : undefined,
        academicGroup: academicGroup.trim() || (role === 'ta' ? (isAr ? 'هيئة معاونة' : 'Faculty TA') : isAr ? 'عام' : 'General'),
        department: department.trim(),
        email: email.trim(),
      });
      setCode('');
      setPassword('');
      setFullName('');
      setSection('');
      setAcademicGroup('');
      setDepartment('');
      setEmail('');
      setNotice(
        role === 'ta'
          ? isAr ? 'تم إنشاء حساب المعيد بنجاح.' : 'TA account created successfully.'
          : isAr ? 'تم إنشاء حساب الطالب بنجاح.' : 'Student account created successfully.',
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء الحساب.' : 'Failed to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(acc: ManagedAccount) {
    setEditingAccount(acc);
    setEditCode(acc.code);
    setEditName(acc.fullName);
    setEditSection(acc.section || '');
    setEditGroup(acc.academicGroup);
    setEditNewPassword('');
    setError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAccount) return;
    if (editingAccount.role === 'student' && editSection.trim().length < 1) {
      setError(isAr ? 'السيكشن مطلوب لحساب الطالب.' : 'Section is required for student accounts.');
      return;
    }
    setEditBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateAccount(editingAccount.id, {
        code: editCode.trim(),
        fullName: editName.trim(),
        section: editingAccount.role === 'student' ? editSection.trim() : undefined,
        academicGroup: editGroup.trim(),
        newPassword: editNewPassword || undefined,
      });
      setEditingAccount(null);
      setNotice(isAr ? 'تم تحديث بيانات الحساب بنجاح.' : 'Account updated successfully.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'فشل تحديث الحساب.' : 'Update failed.');
    } finally {
      setEditBusy(false);
    }
  }

  async function handleDelete(acc: ManagedAccount) {
    const confirmMsg = isAr
      ? `هل تريد حذف حساب "${acc.fullName}" (كود: ${acc.code}) نهائياً؟`
      : `Delete account "${acc.fullName}" (Code: ${acc.code}) permanently?`;
    if (!window.confirm(confirmMsg)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteAccount(acc.id);
      setNotice(isAr ? 'تم حذف الحساب.' : 'Account deleted.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'تعذر حذف الحساب.' : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink mb-1">
            {isAr ? 'صفحة المصمم — إدارة حسابات المعيدين والطلاب' : 'Designer Console — Accounts Management'}
          </h1>
          <p className="text-sm text-ink-secondary">
            {isAr
              ? 'أضف حسابات المعيدين والطلاب بالكود وكلمة السر. يدعم كود المعيد رقماً واحداً أو أكثر.'
              : 'Create TA and student accounts with a code and password. TA codes may be a single digit.'}
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm tabular-nums bg-surface border border-border-hairline rounded-xl px-4 py-2.5">
          <div>
            <span className="text-xs text-ink-muted me-1.5">{isAr ? 'المعيدون:' : 'TAs:'}</span>
            <strong className="font-data text-navy">{taCount}</strong>
          </div>
          <span className="text-border-strong" aria-hidden="true">|</span>
          <div>
            <span className="text-xs text-ink-muted me-1.5">{isAr ? 'الطلاب:' : 'Students:'}</span>
            <strong className="font-data text-emerald-brand">{studentCount}</strong>
          </div>
        </div>
      </div>

      {/* Site Theme & Colors Picker (hidden by default behind toggle button) */}
      <section className="bg-surface border border-border-hairline rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-base font-semibold text-ink">
              <Palette className="w-4 h-4 text-navy" aria-hidden="true" />
              <span>{isAr ? 'ألوان وتصميم المنصة' : 'Platform Theme & Colors'}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span aria-hidden="true">·</span>
              <span>{isAr ? currentPreset.nameAr : currentPreset.nameEn}</span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: currentPreset.preview.primary }} />
                <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: currentPreset.preview.secondary }} />
                <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: currentPreset.preview.accent }} />
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowThemes((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {showThemes ? (
              <>
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
                <span>{isAr ? 'إخفاء التصميمات' : 'Hide Designs'}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
                <span>{isAr ? 'عرض التصميمات' : 'Show Designs'}</span>
              </>
            )}
          </button>
        </div>

        {showThemes && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-3 border-t border-border-hairline">
          {THEME_PRESETS.map((preset) => {
            const isActive = preset.id === activeTheme;
            const isSaving = savingTheme === preset.id;
            const p = preset.preview;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={savingTheme !== null}
                onClick={() => void handleSelectTheme(preset.id)}
                className={`group text-start rounded-xl border-2 p-3 transition-all flex flex-col gap-3 disabled:opacity-70 ${
                  isActive
                    ? 'border-navy bg-navy-soft/40 shadow-sm'
                    : 'border-border-hairline bg-canvas/50 hover:border-border-strong'
                }`}
              >
                {/* Mini live UI mockup swatch */}
                <div
                  className="w-full h-24 rounded-lg overflow-hidden border flex flex-col"
                  style={{ backgroundColor: p.canvas, borderColor: p.border }}
                  aria-hidden="true"
                >
                  <div
                    className="h-6 px-2.5 flex items-center justify-between"
                    style={{ backgroundColor: p.header, borderBottom: `1px solid ${p.border}` }}
                  >
                    <div className="w-8 h-1.5 rounded-full" style={{ backgroundColor: preset.id === 'classic' ? p.primary : '#FFFFFF' }} />
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-1 rounded-full opacity-70" style={{ backgroundColor: preset.id === 'classic' ? p.text : '#FFFFFF' }} />
                      <div className="w-3 h-1 rounded-full opacity-70" style={{ backgroundColor: preset.id === 'classic' ? p.text : '#FFFFFF' }} />
                    </div>
                  </div>
                  <div className="flex-1 p-2 flex flex-col justify-between">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div
                        className="h-7 rounded border p-1 flex flex-col justify-between"
                        style={{ backgroundColor: p.surface, borderColor: p.border }}
                      >
                        <div className="w-5 h-1 rounded-full opacity-50" style={{ backgroundColor: p.text }} />
                        <div className="w-7 h-2 rounded-sm" style={{ backgroundColor: p.secondary }} />
                      </div>
                      <div
                        className="h-7 rounded border p-1 flex flex-col justify-between"
                        style={{ backgroundColor: p.surface, borderColor: p.border }}
                      >
                        <div className="w-6 h-1 rounded-full opacity-50" style={{ backgroundColor: p.text }} />
                        <div className="w-5 h-2 rounded-sm" style={{ backgroundColor: p.accent }} />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <span className="w-3 h-3 rounded-full border border-black/10" style={{ backgroundColor: p.primary }} />
                        <span className="w-3 h-3 rounded-full border border-black/10" style={{ backgroundColor: p.secondary }} />
                        <span className="w-3 h-3 rounded-full border border-black/10" style={{ backgroundColor: p.accent }} />
                      </div>
                      <div className="h-4 w-10 rounded" style={{ backgroundColor: p.primary }} />
                    </div>
                  </div>
                </div>

                <div className="space-y-1 flex-1 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-ink leading-snug">
                      {isAr ? preset.nameAr : preset.nameEn}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-navy text-on-navy shrink-0">
                        <Check className="w-3 h-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    {isSaving
                      ? isAr ? 'جارٍ التطبيق...' : 'Applying...'
                      : isAr ? preset.descAr : preset.descEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
        )}
      </section>

      {/* Smart AI Student Importer from PDF */}
      <AiStudentImporter lang={lang} onImported={onRefresh} />

      {/* Create account form */}
      <form onSubmit={handleCreate} className="bg-surface border border-border-hairline rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-hairline">
          <div className="flex items-center gap-2 text-base font-semibold text-ink">
            <UserPlus className="w-4 h-4 text-navy" aria-hidden="true" />
            <span>{isAr ? 'إضافة حساب جديد' : 'Add New Account'}</span>
          </div>

          <div className="flex items-center gap-1 p-1 bg-canvas rounded-lg">
            <button
              type="button"
              onClick={() => setRole('ta')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                role === 'ta' ? 'bg-surface text-navy shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {isAr ? 'حساب معيد' : 'Teaching Assistant'}
            </button>
            <button
              type="button"
              onClick={() => setRole('student')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                role === 'student' ? 'bg-surface text-navy shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {isAr ? 'حساب طالب' : 'Student Account'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="des-code" className="block text-xs font-medium text-ink mb-1.5">
              {role === 'ta'
                ? isAr ? 'كود المعيد (يمكن رقم واحد مثلاً: 1)' : 'TA Code (can be 1 digit, e.g. 1)'
                : isAr ? 'كود الطالب / الرقم الجامعي' : 'Student Code / University ID'}
            </label>
            <input
              id="des-code"
              type="text"
              required
              minLength={1}
              maxLength={40}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={role === 'ta' ? '1' : '20261001'}
              className="w-full px-3.5 py-2.5 text-sm font-data bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>

          <div>
            <label htmlFor="des-pass" className="block text-xs font-medium text-ink mb-1.5">
              {isAr ? 'كلمة السر (4 أحرف على الأقل)' : 'Password (min 4 chars)'}
            </label>
            <input
              id="des-pass"
              type="password"
              required
              minLength={4}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>

          <div>
            <label htmlFor="des-name" className="block text-xs font-medium text-ink mb-1.5">
              {isAr ? 'الاسم الكامل' : 'Full Name'}
            </label>
            <input
              id="des-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={role === 'ta' ? (isAr ? 'م. أحمد علي' : 'TA Ahmed Ali') : isAr ? 'سارة محمود حسن' : 'Sara Mahmoud'}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>

          {role === 'student' && (
            <div>
              <label htmlFor="des-section" className="block text-xs font-medium text-ink mb-1.5">
                {isAr ? 'السيكشن (مطلوب)' : 'Section (required)'}
              </label>
              <input
                id="des-section"
                type="text"
                required
                minLength={1}
                maxLength={40}
                value={section}
                onChange={(e) => setSection(e.target.value)}
                placeholder={isAr ? 'مثال: 11' : 'e.g. 11'}
                className="w-full px-3.5 py-2.5 text-sm font-data bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
              />
            </div>
          )}

          <div>
            <label htmlFor="des-group" className="block text-xs font-medium text-ink mb-1.5">
              {role === 'ta'
                ? isAr ? 'القسم / التخصص (اختياري)' : 'Department / Course (optional)'
                : isAr ? 'الفرقة / الشعبة (اختياري)' : 'Year / Program (optional)'}
            </label>
            <input
              id="des-group"
              type="text"
              maxLength={80}
              value={academicGroup}
              onChange={(e) => setAcademicGroup(e.target.value)}
              placeholder={role === 'ta' ? (isAr ? 'علوم الحاسب' : 'Computer Science') : isAr ? 'الفرقة الثالثة - برنامج AI' : 'Year 3 - AI Program'}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>

          <div>
            <label htmlFor="des-email" className="block text-xs font-medium text-ink mb-1.5">
              {isAr ? 'البريد الإلكتروني (اختياري)' : 'Email (optional)'}
            </label>
            <input
              id="des-email"
              type="email"
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-data bg-surface border border-border-strong rounded-lg focus:outline-none focus:border-navy"
            />
          </div>

          {role === 'ta' && (
            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
              >
                {submitting
                  ? isAr ? 'جارٍ الإضافة...' : 'Adding...'
                  : isAr ? 'إضافة المعيد' : 'Create TA Account'}
              </button>
            </div>
          )}
        </div>

        {role === 'student' && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-8 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
            >
              {submitting
                ? isAr ? 'جارٍ الإضافة...' : 'Adding...'
                : isAr ? 'إضافة الطالب' : 'Create Student Account'}
            </button>
          </div>
        )}

        {error && (
          <div className="text-sm text-crimson-brand bg-crimson-soft border border-crimson-border rounded-lg px-4 py-2.5">
            {error}
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 text-sm text-emerald-brand bg-emerald-soft border border-emerald-border rounded-lg px-4 py-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}
      </form>

      {/* Collapsible Database Maintenance & Safe Backup */}
      <section className="bg-surface border border-border-hairline rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-base font-semibold text-ink">
            <Database className="w-4 h-4 text-navy" aria-hidden="true" />
            <span>{isAr ? 'صيانة قاعدة البيانات والنسخ الاحتياطي' : 'Database Maintenance & Backup'}</span>
          </div>
          <button
            type="button"
            onClick={() => void toggleMaintenancePanel()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink-secondary bg-canvas border border-border-hairline hover:bg-surface-muted rounded-lg transition-colors whitespace-nowrap"
          >
            {showMaintenance ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
            <span>{showMaintenance ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'عرض أدوات الصيانة' : 'Show Maintenance')}</span>
          </button>
        </div>

        {showMaintenance && (
          <div className="pt-3 border-t border-border-hairline space-y-4">
            <p className="text-xs text-ink-secondary leading-relaxed">
              {isAr
                ? 'تعمل مهمة التنظيف التلقائية كل ٦ ساعات لحذف سجلات القفل القديمة المحلولة (أكثر من ٣٠ يوماً) والبيانات اليتيمة والجلسات غير النشطة فقط، ولا تمس أبداً حسابات المستخدمين أو الاختبارات أو نتائج الطلاب.'
                : 'Automatic cleanup runs every 6 hours to prune stale resolved lock logs (older than 30 days) and orphaned entries only. User accounts, exams, and attempts are never deleted.'}
            </p>

            {maintStats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-canvas border border-border-hairline rounded-lg p-3">
                  <span className="text-ink-muted block mb-1">{isAr ? 'الحسابات المحفوظة' : 'Accounts'}</span>
                  <strong className="font-data text-base text-ink tabular-nums">{maintStats.accounts}</strong>
                </div>
                <div className="bg-canvas border border-border-hairline rounded-lg p-3">
                  <span className="text-ink-muted block mb-1">{isAr ? 'المحاولات المحفوظة' : 'Attempts'}</span>
                  <strong className="font-data text-base text-ink tabular-nums">{maintStats.attempts}</strong>
                </div>
                <div className="bg-canvas border border-border-hairline rounded-lg p-3">
                  <span className="text-ink-muted block mb-1">{isAr ? 'أقفال نشطة حالياً' : 'Active Locks'}</span>
                  <strong className="font-data text-base text-crimson-brand tabular-nums">{maintStats.activeLocks}</strong>
                </div>
                <div className="bg-canvas border border-border-hairline rounded-lg p-3">
                  <span className="text-ink-muted block mb-1">{isAr ? 'سجلات قديمة للتنظيف' : 'Stale Records'}</span>
                  <strong className="font-data text-base text-amber-brand tabular-nums">
                    {maintStats.staleUnlockedLocks + maintStats.orphanQuestions}
                  </strong>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleDownloadBackup()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-navy bg-navy-soft hover:bg-border-hairline rounded-lg transition-colors disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{backupBusy ? (isAr ? 'جارٍ التجهيز...' : 'Preparing...') : (isAr ? 'تحميل نسخة احتياطية (JSON)' : 'Download Backup (JSON)')}</span>
              </button>
              <button
                type="button"
                disabled={maintBusy}
                onClick={() => void handleRunCleanup()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${maintBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{maintBusy ? (isAr ? 'جارٍ التنظيف...' : 'Cleaning...') : (isAr ? 'تنظيف البيانات المؤقتة الآن' : 'Run Safe Cleanup Now')}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Locked Exams / Anti-Cheat Approvals directly inside Designer Console */}
      <section className="bg-surface border border-border-hairline rounded-xl p-5 sm:p-6">
        <LockedExamsPanel
          lang={lang}
          locks={locks}
          loading={locksLoading}
          isDesigner
          embedded
          onRefresh={onRefreshLocks}
          onUnlock={onUnlockLock}
        />
      </section>

      {/* Accounts directory table */}
      <section className="bg-surface border border-border-hairline rounded-xl overflow-hidden">
        <div className="p-5 border-b border-border-hairline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-base font-semibold text-ink">
            <Users className="w-4 h-4 text-navy" aria-hidden="true" />
            <span>{isAr ? 'قائمة الحسابات المسجلة' : 'Registered Accounts'}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setAccountsPage(1);
                }}
                placeholder={isAr ? 'بحث بالاسم أو الكود...' : 'Search name or code...'}
                className="ps-9 pe-3 py-1.5 text-xs bg-canvas border border-border-hairline rounded-lg focus:bg-surface focus:outline-none focus:border-navy w-52"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-canvas rounded-lg text-xs">
              {(['all', 'ta', 'student'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setFilterRole(r);
                    setAccountsPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap ${
                    filterRole === r ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {r === 'all' ? (isAr ? 'الكل' : 'All') : r === 'ta' ? (isAr ? 'المعيدون' : 'TAs') : isAr ? 'الطلاب' : 'Students'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-ink-muted">{isAr ? 'جارٍ التحميل...' : 'Loading...'}</div>
        ) : visibleAccounts.length === 0 ? (
          <div className="p-10 text-center text-sm text-ink-muted">
            {isAr
              ? 'لا توجد حسابات مطابقة بعد. أضف أول حساب معيد أو طالب من النموذج أعلاه.'
              : 'No matching accounts yet. Add your first TA or student above.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas border-b border-border-hairline text-xs font-semibold text-ink-secondary">
                <tr>
                  <th className="text-start px-5 py-3">{isAr ? 'الدور' : 'Role'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'الكود' : 'Code'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'الاسم الكامل' : 'Full Name'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'السيكشن' : 'Section'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'الشعبة / القسم' : 'Group / Dept'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'البريد الإلكتروني' : 'Email'}</th>
                  <th className="text-start px-5 py-3">{isAr ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {visibleAccounts
                  .slice((accountsPage - 1) * ACCOUNTS_PAGE_SIZE, accountsPage * ACCOUNTS_PAGE_SIZE)
                  .map((acc) => (
                  <tr key={acc.id} className="hover:bg-canvas/70 transition-colors">
                    <td className="px-5 py-3 text-xs font-semibold whitespace-nowrap">
                      <span className={acc.role === 'ta' ? 'text-navy' : 'text-emerald-brand'}>
                        {acc.role === 'ta' ? (isAr ? 'معيد' : 'TA') : isAr ? 'طالب' : 'Student'}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-data tabular-nums font-semibold text-ink">{acc.code}</td>
                    <td className="px-5 py-3 text-ink">
                      <span>{acc.fullName}</span>
                      {acc.mustChangePassword && (
                        <span className="block text-[11px] font-medium text-amber-brand mt-0.5">
                          {isAr ? 'بانتظار تغيير كلمة السر الأولى' : 'Must change initial password'}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs font-data text-navy font-semibold">
                      {acc.role === 'student' ? (acc.section || '—') : '—'}
                    </td>
                    <td className="px-5 py-3 text-xs text-ink-secondary">{acc.academicGroup || '—'}</td>
                    <td className="px-5 py-3 text-xs font-data text-ink-muted">{acc.email || '—'}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(acc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-navy bg-surface-muted hover:bg-border-hairline rounded-md"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isAr ? 'تعديل / كلمة السر' : 'Edit / Password'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(acc)}
                          aria-label={isAr ? 'حذف' : 'Delete'}
                          className="p-1.5 text-crimson-brand hover:bg-crimson-soft rounded-md"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {visibleAccounts.length > ACCOUNTS_PAGE_SIZE && (() => {
          const totalPages = Math.max(1, Math.ceil(visibleAccounts.length / ACCOUNTS_PAGE_SIZE));
          const safePage = Math.min(accountsPage, totalPages);
          return (
            <div className="px-5 py-3 border-t border-border-hairline bg-canvas/60 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary">
              <span className="tabular-nums">
                {isAr
                  ? `عرض ${(safePage - 1) * ACCOUNTS_PAGE_SIZE + 1}–${Math.min(safePage * ACCOUNTS_PAGE_SIZE, visibleAccounts.length)} من ${visibleAccounts.length} حساب`
                  : `Showing ${(safePage - 1) * ACCOUNTS_PAGE_SIZE + 1}–${Math.min(safePage * ACCOUNTS_PAGE_SIZE, visibleAccounts.length)} of ${visibleAccounts.length}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setAccountsPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-surface border border-border-strong font-medium hover:bg-surface-muted disabled:opacity-45"
                >
                  {isAr ? 'السابق' : 'Previous'}
                </button>
                <span className="font-data tabular-nums px-1">{safePage} / {totalPages}</span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setAccountsPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg bg-surface border border-border-strong font-medium hover:bg-surface-muted disabled:opacity-45"
                >
                  {isAr ? 'التالي' : 'Next'}
                </button>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Edit / Reset Password Modal */}
      {editingAccount && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-surface border border-border-hairline rounded-xl p-6 max-w-md w-full space-y-4"
          >
            <h2 className="text-lg font-bold text-ink">
              {isAr ? 'تعديل الحساب وتغيير كلمة السر' : 'Edit Account & Reset Password'}
            </h2>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                {isAr ? 'الكود' : 'Code'}
              </label>
              <input
                type="text"
                required
                minLength={1}
                maxLength={40}
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-data border border-border-strong rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                {isAr ? 'الاسم الكامل' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border-strong rounded-lg"
              />
            </div>
            {editingAccount.role === 'student' && (
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  {isAr ? 'السيكشن (مطلوب)' : 'Section (required)'}
                </label>
                <input
                  type="text"
                  required
                  minLength={1}
                  maxLength={40}
                  value={editSection}
                  onChange={(e) => setEditSection(e.target.value)}
                  placeholder={isAr ? 'مثال: 11' : 'e.g. 11'}
                  className="w-full px-3 py-2 text-sm font-data border border-border-strong rounded-lg"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                {isAr ? 'الشعبة / القسم' : 'Group / Department'}
              </label>
              <input
                type="text"
                maxLength={80}
                value={editGroup}
                onChange={(e) => setEditGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border-strong rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                {isAr ? 'كلمة سر جديدة (اتركه فارغاً للإبقاء على الحالية)' : 'New Password (leave blank to keep current)'}
              </label>
              <input
                type="password"
                minLength={4}
                maxLength={128}
                value={editNewPassword}
                onChange={(e) => setEditNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border-strong rounded-lg"
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="px-4 py-2 text-sm text-ink-secondary bg-surface border border-border-strong rounded-lg"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="px-5 py-2 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg disabled:opacity-60"
              >
                {editBusy ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : isAr ? 'حفظ التغييرات' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

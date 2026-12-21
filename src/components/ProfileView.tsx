import React, { useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import type { Language, UserProfile } from '../types';
import type { Translations } from '../i18n';

interface ProfileViewProps {
  t: Translations;
  lang: Language;
  email: string;
  initialProfile: UserProfile | null;
  isStudent?: boolean;
  mustChangePassword?: boolean;
  onChangePassword: (payload: { currentPassword: string; newPassword: string }) => Promise<void>;
}

export function ProfileView({
  t,
  lang,
  email,
  initialProfile,
  isStudent,
  mustChangePassword,
  onChangePassword,
}: ProfileViewProps) {
  const isAr = lang === 'ar';

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    if (!currentPassword) {
      setError(isAr ? 'يرجى إدخال كلمة السر الحالية.' : 'Please enter your current password.');
      return;
    }
    if (newPassword.length < 4) {
      setError(isAr ? 'كلمة السر الجديدة يجب ألا تقل عن 4 أحرف.' : 'New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(isAr ? 'كلمة السر الجديدة وتأكيدها غير متطابقتين.' : 'New passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      await onChangePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : isAr ? 'تعذر تحديث كلمة السر.' : 'Password update failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      {mustChangePassword && (
        <div className="w-full max-w-xl bg-amber-soft border border-amber-border rounded-xl p-4 sm:p-5 text-sm text-amber-ink space-y-1">
          <p className="font-bold">
            {isAr
              ? 'مطلوب تغيير كلمة السر المؤقتة لتأمين حسابك'
              : 'Please change your temporary password'}
          </p>
          <p className="text-xs leading-relaxed">
            {isAr
              ? 'تم إنشاء حسابك باستخدام كودك الجامعي ككلمة سر مبدئية. أدخل كودك في خانة «كلمة السر الحالية»، ثم اختر كلمة سر جديدة خاصة بك (مختلفة عن الكود) حتى تتمكن من دخول الاختبارات.'
              : 'Your account was created using your student code as the initial password. Enter your code as the current password and pick a new password (different from your code) to unlock your exams.'}
          </p>
        </div>
      )}

      {/* Read-only personal details */}
      <section className="w-full max-w-xl bg-surface border border-border-hairline rounded-xl p-6 sm:p-8 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-ink">{t.navProfile}</h1>
          <p className="text-xs text-ink-muted flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {isAr
                ? 'البيانات الشخصية للعرض فقط ولا يمكن تعديلها إلا من خلال المصمم.'
                : 'Personal details are read-only and can only be edited by the Designer.'}
            </span>
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t.fullName}</label>
            <input
              type="text"
              readOnly
              disabled
              value={initialProfile?.fullName || '—'}
              className="w-full px-3.5 py-2.5 text-sm bg-surface-muted text-ink-secondary border border-border-hairline rounded-lg cursor-not-allowed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t.universityId}</label>
              <input
                type="text"
                readOnly
                disabled
                value={initialProfile?.universityId || '—'}
                className="w-full px-3.5 py-2.5 text-sm font-data bg-surface-muted text-ink-secondary border border-border-hairline rounded-lg cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t.academicGroup}</label>
              <input
                type="text"
                readOnly
                disabled
                value={initialProfile?.academicGroup || '—'}
                className="w-full px-3.5 py-2.5 text-sm bg-surface-muted text-ink-secondary border border-border-hairline rounded-lg cursor-not-allowed"
              />
            </div>
          </div>

          {isStudent && (
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                {isAr ? 'السيكشن' : 'Section'}
              </label>
              <input
                type="text"
                readOnly
                disabled
                value={initialProfile?.section || '—'}
                className="w-full px-3.5 py-2.5 text-sm font-data bg-surface-muted text-ink-secondary border border-border-hairline rounded-lg cursor-not-allowed"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">{t.email}</label>
            <input
              type="text"
              readOnly
              disabled
              value={email || initialProfile?.email || '—'}
              className="w-full px-3.5 py-2.5 text-sm font-data bg-surface-muted text-ink-secondary border border-border-hairline rounded-lg cursor-not-allowed"
            />
          </div>
        </div>
      </section>

      {/* Change Password Only Form */}
      <section className="w-full max-w-xl bg-surface border border-border-hairline rounded-xl p-6 sm:p-8 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-ink">{isAr ? 'تغيير كلمة السر' : 'Change Password'}</h2>
          <p className="text-xs text-ink-muted">
            {isAr
              ? 'أدخل كلمة السر الحالية ثم كلمة السر الجديدة لتحديث بيانات الدخول الخاصة بك.'
              : 'Enter your current password and choose a new password.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="pw-current" className="block text-sm font-medium text-ink mb-1.5">
              {isAr ? 'كلمة السر الحالية' : 'Current Password'}
            </label>
            <input
              id="pw-current"
              type="password"
              required
              autoComplete="current-password"
              placeholder={
                mustChangePassword
                  ? isAr
                    ? 'أدخل كودك الجامعي هنا'
                    : 'Enter your student code here'
                  : undefined
              }
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pw-new" className="block text-sm font-medium text-ink mb-1.5">
                {isAr ? 'كلمة السر الجديدة' : 'New Password'}
              </label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={4}
                maxLength={128}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
              />
            </div>

            <div>
              <label htmlFor="pw-confirm" className="block text-sm font-medium text-ink mb-1.5">
                {isAr ? 'تأكيد كلمة السر الجديدة' : 'Confirm New Password'}
              </label>
              <input
                id="pw-confirm"
                type="password"
                required
                minLength={4}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
              />
            </div>
          </div>

          {error && (
            <p className="text-sm text-crimson-brand bg-crimson-soft border border-crimson-border rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 text-sm text-emerald-brand bg-emerald-soft border border-emerald-border rounded-lg px-3.5 py-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isAr ? 'تم تغيير كلمة السر بنجاح.' : 'Password updated successfully.'}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto px-6 py-2.5 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
          >
            {saving
              ? isAr ? 'جارٍ الحفظ...' : 'Saving...'
              : isAr ? 'تحديث كلمة السر' : 'Update Password'}
          </button>
        </form>
      </section>
    </div>
  );
}

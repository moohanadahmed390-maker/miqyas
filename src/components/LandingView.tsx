import React, { useState } from 'react';
import { BookOpen, Clock, BarChart3, Globe, Lock } from 'lucide-react';
import type { Language } from '../types';
import type { Translations } from '../i18n';

type LoginTab = 'student' | 'ta' | 'designer';

interface LandingViewProps {
  t: Translations;
  lang: Language;
  designerMode: 'env' | 'claimed' | 'unclaimed';
  onToggleLang: () => void;
  onLoginCode: (role: 'student' | 'ta', code: string, password: string) => Promise<void>;
  onLoginDesigner: (passcode: string) => Promise<void>;
  onClaimDesigner: (passcode: string) => Promise<void>;
  authLoading: boolean;
  authError: string | null;
}

export function LandingView({
  t,
  lang,
  designerMode,
  onToggleLang,
  onLoginCode,
  onLoginDesigner,
  onClaimDesigner,
  authLoading,
  authError,
}: LandingViewProps) {
  const isAr = lang === 'ar';

  const [tab, setTab] = useState<LoginTab>('student');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [designerPass, setDesignerPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (tab === 'designer') {
      if (designerMode === 'unclaimed') {
        if (designerPass.length < 4) {
          setLocalError(isAr ? 'كلمة السر يجب ألا تقل عن 4 أحرف.' : 'Passcode must be at least 4 characters.');
          return;
        }
        if (designerPass !== confirmPass) {
          setLocalError(isAr ? 'كلمتا السر غير متطابقتين.' : 'Passcodes do not match.');
          return;
        }
        await onClaimDesigner(designerPass);
      } else {
        await onLoginDesigner(designerPass);
      }
      return;
    }

    if (code.trim().length < 1) {
      setLocalError(isAr ? 'يرجى إدخال الكود.' : 'Please enter your code.');
      return;
    }
    if (!password) {
      setLocalError(isAr ? 'يرجى إدخال كلمة السر.' : 'Please enter your password.');
      return;
    }
    await onLoginCode(tab, code.trim(), password);
  }

  const displayedError = localError || authError;

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full bg-[var(--color-header-bg)] border-b border-[var(--color-header-border)] transition-colors">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-xl font-bold tracking-tight text-[var(--color-header-text)] whitespace-nowrap shrink-0">
            {t.brand}
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--color-header-link)]">
            <a href="#features" className="hover:text-[var(--color-header-link-active)] transition-colors whitespace-nowrap shrink-0">
              {t.samplePreviewHeading}
            </a>
          </nav>
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--color-header-btn-text)] bg-[var(--color-header-btn-bg)] hover:bg-[var(--color-header-btn-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.switchLang}</span>
          </button>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-[1280px] mx-auto px-6 pt-12 pb-16">
          <div className="max-w-lg mx-auto">
            {/* Role-based Login Card */}
            <div className="flex flex-col justify-center">
              <div className="bg-surface border border-border-hairline rounded-xl p-6 sm:p-8 space-y-6">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-navy">{t.heroEyebrow}</p>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink leading-tight">
                    {isAr ? 'تسجيل الدخول إلى المنصة' : 'Sign in to Miqyas'}
                  </h1>
                  <p className="text-sm text-ink-secondary">
                    {isAr
                      ? 'اختر نوع الحساب وأدخل بيانات الدخول المعتمدة من المصمم.'
                      : 'Select your role and sign in with the credentials issued by the Designer.'}
                  </p>
                </div>

                {/* Role switcher */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-canvas rounded-lg border border-border-hairline">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('student');
                      setLocalError(null);
                    }}
                    className={`py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                      tab === 'student' ? 'bg-surface text-navy shadow-sm' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {isAr ? 'طالب' : 'Student'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('ta');
                      setLocalError(null);
                    }}
                    className={`py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                      tab === 'ta' ? 'bg-surface text-navy shadow-sm' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {isAr ? 'معيد' : 'TA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('designer');
                      setLocalError(null);
                    }}
                    className={`py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                      tab === 'designer' ? 'bg-surface text-navy shadow-sm' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {isAr ? 'المصمم' : 'Designer'}
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {tab === 'designer' ? (
                    <>
                      {designerMode === 'unclaimed' && (
                        <div className="text-xs text-navy bg-navy-soft border border-border-strong rounded-lg px-3.5 py-2.5 leading-relaxed flex items-start gap-2">
                          <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            {isAr
                              ? 'إعداد أول تشغيل: عيّن كلمة سر صفحة المصمم الآن لحمايتها وتفعيل إضافة حسابات المعيدين والطلاب.'
                              : 'First-run setup: set the Designer passcode now to unlock TA and student account management.'}
                          </span>
                        </div>
                      )}

                      <div>
                        <label htmlFor="login-designer-pass" className="block text-sm font-medium text-ink mb-1.5">
                          {designerMode === 'unclaimed'
                            ? isAr ? 'تعيين كلمة سر المصمم' : 'Set Designer Passcode'
                            : isAr ? 'كلمة سر المصمم' : 'Designer Passcode'}
                        </label>
                        <input
                          id="login-designer-pass"
                          type="password"
                          required
                          autoComplete="current-password"
                          value={designerPass}
                          onChange={(e) => setDesignerPass(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
                        />
                      </div>

                      {designerMode === 'unclaimed' && (
                        <div>
                          <label htmlFor="login-designer-confirm" className="block text-sm font-medium text-ink mb-1.5">
                            {isAr ? 'تأكيد كلمة سر المصمم' : 'Confirm Designer Passcode'}
                          </label>
                          <input
                            id="login-designer-confirm"
                            type="password"
                            required
                            value={confirmPass}
                            onChange={(e) => setConfirmPass(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div>
                        <label htmlFor="login-code" className="block text-sm font-medium text-ink mb-1.5">
                          {tab === 'ta'
                            ? isAr ? 'كود المعيد (يمكن رقم واحد)' : 'TA Code (single digit allowed)'
                            : isAr ? 'كود الطالب / الرقم الجامعي' : 'Student Code / University ID'}
                        </label>
                        <input
                          id="login-code"
                          type="text"
                          required
                          minLength={1}
                          maxLength={40}
                          autoComplete="username"
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                          placeholder={tab === 'ta' ? '1' : '20261001'}
                          className="w-full px-3.5 py-2.5 text-sm font-data bg-surface border border-border-strong rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
                        />
                      </div>

                      <div>
                        <label htmlFor="login-password" className="block text-sm font-medium text-ink mb-1.5">
                          {isAr ? 'كلمة السر' : 'Password'}
                        </label>
                        <input
                          id="login-password"
                          type="password"
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 text-sm bg-surface border border-border-strong rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
                        />
                      </div>
                    </>
                  )}

                  {displayedError && (
                    <div className="text-sm text-crimson-brand bg-crimson-soft border border-crimson-border rounded-lg px-4 py-2.5">
                      {displayedError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-3 text-sm font-semibold text-on-navy bg-navy hover:bg-navy-hover rounded-lg transition-colors disabled:opacity-60"
                  >
                    {authLoading
                      ? isAr ? 'جارٍ التحقق...' : 'Signing in...'
                      : tab === 'designer' && designerMode === 'unclaimed'
                      ? isAr ? 'حفظ كلمة السر ودخول صفحة المصمم' : 'Set Passcode & Enter Designer'
                      : isAr ? 'دخول' : 'Sign In'}
                  </button>
                </form>

                <p className="text-xs text-ink-muted leading-relaxed">
                  {tab === 'designer'
                    ? isAr
                      ? 'من صفحة المصمم يمكنك إنشاء وإدارة حسابات المعيدين والطلاب والتحكم الكامل في الاختبارات.'
                      : 'Use the Designer console to add TA and student accounts and oversee all exams.'
                    : isAr
                    ? 'إذا لم يكن لديك كود أو كلمة سر بعد، تواصل مع المصمم لإنشاء حسابك.'
                    : 'Contact the Designer if you need a code or password reset.'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 text-center space-y-3 max-w-2xl mx-auto">
            <h2 className="text-lg font-semibold text-navy">{t.heroTitle}</h2>
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-ink-muted">
              <span>{isAr ? 'اختيار من متعدد (٤ خيارات)' : '4-Option MCQ'}</span>
              <span aria-hidden="true">·</span>
              <span>{isAr ? 'صح / خطأ' : 'True / False'}</span>
              <span aria-hidden="true">·</span>
              <span>{isAr ? 'تحليلات PDF ذكية' : 'AI PDF Analytics'}</span>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-ink-secondary">
              <span className="font-medium text-ink-muted">{isAr ? 'تصميم:' : 'Designed by:'}</span>
              <span dir="ltr" className="font-semibold text-ink">Muhanaad Ahmed Abdalpary</span>
              <span aria-hidden="true" className="text-border-strong">|</span>
              <span className="font-medium text-navy">سيكشن 11 · برنامج AI</span>
            </div>
          </div>

          <div id="features" className="mt-14 pt-10 border-t border-border-hairline">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <article className="bg-surface border border-border-hairline rounded-xl p-6">
                <BookOpen className="w-5 h-5 text-navy mb-4" aria-hidden="true" />
                <h3 className="text-base font-semibold text-ink mb-2">{t.heroFeature1Title}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{t.heroFeature1Body}</p>
              </article>
              <article className="bg-surface border border-border-hairline rounded-xl p-6">
                <Clock className="w-5 h-5 text-navy mb-4" aria-hidden="true" />
                <h3 className="text-base font-semibold text-ink mb-2">{t.heroFeature2Title}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{t.heroFeature2Body}</p>
              </article>
              <article className="bg-surface border border-border-hairline rounded-xl p-6">
                <BarChart3 className="w-5 h-5 text-navy mb-4" aria-hidden="true" />
                <h3 className="text-base font-semibold text-ink mb-2">{t.heroFeature3Title}</h3>
                <p className="text-sm text-ink-secondary leading-relaxed">{t.heroFeature3Body}</p>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-hairline bg-surface py-6">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-ink-muted">
          <span>{t.brand} · {isAr ? 'منصة محاكاة الاختبارات الجامعية' : 'University Exam Simulator'}</span>
          <span>{isAr ? 'طالب · معيد · المصمم' : 'Student · TA · Designer'}</span>
        </div>
      </footer>
    </div>
  );
}

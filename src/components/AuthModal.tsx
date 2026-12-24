import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AtSign,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { Modal } from './Modal';
import { useLibrary } from '../context/LibraryContext';
import { listUsers, validateEmail, validateName, validatePassword, type AuthUser } from '../lib/auth';

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

const EMPTY_ERRORS: FieldErrors = {};

export function AuthModal() {
  const { authOpen, authMode, closeAuth, openAuth, signIn, signUp } = useLibrary();
  const isSignUp = authMode === 'signup';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>(EMPTY_ERRORS);
  const [localAccounts, setLocalAccounts] = useState<AuthUser[]>([]);

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);

  // Reset transient state whenever the modal opens or the mode flips.
  useEffect(() => {
    if (!authOpen) {
      wasOpen.current = false;
      return;
    }
    if (!wasOpen.current) {
      setPassword('');
      setShowPassword(false);
      setError(null);
      setFieldErrors(EMPTY_ERRORS);
      setSubmitting(false);
      setLocalAccounts(listUsers());
      setRemember(true);
    }
    wasOpen.current = true;
  }, [authOpen, authMode]);

  useEffect(() => {
    if (!authOpen) return;
    const timer = window.setTimeout(() => {
      if (isSignUp) nameRef.current?.focus();
      else emailRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [authOpen, authMode, isSignUp]);

  const switchMode = (mode: 'signin' | 'signup') => {
    if (mode === authMode) return;
    setError(null);
    setFieldErrors(EMPTY_ERRORS);
    setPassword('');
    openAuth(mode);
  };

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    if (isSignUp) {
      const nameError = validateName(name);
      if (nameError) errors.name = nameError;
    }
    const emailError = validateEmail(email);
    if (emailError) errors.email = emailError;
    if (isSignUp) {
      const passwordError = validatePassword(password);
      if (passwordError) errors.password = passwordError;
    } else if (!password) {
      errors.password = 'اكتب كلمة السر.';
    }
    return errors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errors = validate();
    setFieldErrors(errors);
    if (errors.name || errors.email || errors.password) {
      const firstRef = errors.name ? nameRef : errors.email ? emailRef : null;
      firstRef?.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = isSignUp
        ? await signUp({ name, email, password, remember })
        : await signIn({ email, password, remember });
      if (!result.ok) {
        setError(result.message ?? 'حصلت مشكلة. جرّب تاني.');
        setSubmitting(false);
      }
      // On success the provider closes this modal and resets transient UI.
    } catch {
      setError('حصلت مشكلة غير متوقعة. جرّب تاني.');
      setSubmitting(false);
    }
  };

  const prefillEmail = (value: string) => {
    setEmail(value);
    setError(null);
    setFieldErrors((prev) => ({ ...prev, email: undefined }));
    window.setTimeout(() => emailRef.current?.focus(), 0);
  };

  return (
    <Modal
      open={authOpen}
      onClose={closeAuth}
      size="sm"
      ariaLabel={isSignUp ? 'إنشاء حساب محلي' : 'تسجيل الدخول'}
      layer={260}
      className="auth-panel"
    >
      <div className="auth">
        <header className="auth-head">
          <span className="icon-badge gold">
            {isSignUp ? <UserPlus size={20} /> : <KeyRound size={20} />}
          </span>
          <div>
            <h2>{isSignUp ? 'اعمل حسابك في حكاية' : 'أهلًا بيك تاني'}</h2>
            <p>
              {isSignUp
                ? 'حساب محلي على الجهاز ده — مكتبتك تبقى ليك لوحدك.'
                : 'سجّل دخولك وارجع لمكتبتك زي ما سيبتها.'}
            </p>
          </div>
        </header>

        <div className="auth-tabs" role="tablist" aria-label="تسجيل الدخول أو إنشاء حساب">
          <button
            type="button"
            role="tab"
            aria-selected={!isSignUp}
            className={`auth-tab ${!isSignUp ? 'active' : ''}`}
            onClick={() => switchMode('signin')}
          >
            <LogIn size={15} /> دخول
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSignUp}
            className={`auth-tab ${isSignUp ? 'active' : ''}`}
            onClick={() => switchMode('signup')}
          >
            <UserPlus size={15} /> حساب جديد
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {!isSignUp && localAccounts.length > 0 ? (
            <div className="auth-accounts">
              <span className="auth-accounts-label">حسابات محفوظة على الجهاز ده</span>
              <div className="auth-accounts-row">
                {localAccounts.slice(0, 4).map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    className={`auth-account-chip ${email.trim().toLowerCase() === account.email ? 'active' : ''}`}
                    onClick={() => prefillEmail(account.email)}
                    title={account.email}
                  >
                    <span className="auth-account-avatar">{account.name.trim().charAt(0) || '؟'}</span>
                    <span>{account.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {isSignUp ? (
            <label className="field">
              <span className="field-label">الاسم</span>
              <span className="input-wrap">
                <UserRound size={17} className="input-icon" />
                <input
                  ref={nameRef}
                  className={`input auth-input ${fieldErrors.name ? 'input-error' : ''}`}
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="مثلاً: محمد"
                  autoComplete="name"
                  maxLength={30}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'auth-name-error' : undefined}
                />
              </span>
              {fieldErrors.name ? (
                <span className="field-error" id="auth-name-error" role="alert">
                  {fieldErrors.name}
                </span>
              ) : null}
            </label>
          ) : null}

          <label className="field">
            <span className="field-label">الإيميل</span>
            <span className="input-wrap">
              <AtSign size={17} className="input-icon" />
              <input
                ref={emailRef}
                className={`input auth-input auth-input-ltr ${fieldErrors.email ? 'input-error' : ''}`}
                type="email"
                inputMode="email"
                dir="ltr"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="name@example.com"
                autoComplete={isSignUp ? 'email' : 'username'}
                maxLength={120}
                spellCheck={false}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
              />
            </span>
            {fieldErrors.email ? (
              <span className="field-error" id="auth-email-error" role="alert">
                {fieldErrors.email}
              </span>
            ) : null}
          </label>

          <label className="field">
            <span className="field-label">كلمة السر</span>
            <span className="auth-password-wrap">
              <span className="input-wrap">
                <KeyRound size={17} className="input-icon" />
                <input
                  className={`input auth-input auth-password-input ${fieldErrors.password ? 'input-error' : ''}`}
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    if (error) setError(null);
                  }}
                  placeholder={isSignUp ? '8 حروف على الأقل + رقم' : 'كلمة السر'}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  maxLength={200}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'auth-password-error' : isSignUp ? 'auth-password-hint' : undefined}
                />
              </span>
              <button
                type="button"
                className="auth-eye"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                title={showPassword ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
            {fieldErrors.password ? (
              <span className="field-error" id="auth-password-error" role="alert">
                {fieldErrors.password}
              </span>
            ) : isSignUp ? (
              <span className="field-hint" id="auth-password-hint">
                كلمة السر لازم تكون 8 حروف على الأقل وفيها حرف ورقم. بنحفظها مشفّرة (PBKDF2) على الجهاز ده.
              </span>
            ) : null}
          </label>

          <label className="auth-remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <span>فضلني داخل على الجهاز ده</span>
          </label>

          {error ? (
            <div className="auth-error" role="alert">
              {error}
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary auth-submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={17} className="spin" /> {isSignUp ? 'بنعمل حسابك…' : 'بنسجّل دخولك…'}
              </>
            ) : isSignUp ? (
              <>
                <UserPlus size={17} /> اعمل الحساب
              </>
            ) : (
              <>
                <LogIn size={17} /> سجّل الدخول
              </>
            )}
          </button>
        </form>

        <div className="auth-switch">
          {isSignUp ? (
            <p>
              عندك حساب على الجهاز ده؟{' '}
              <button type="button" onClick={() => switchMode('signin')}>
                سجّل الدخول
              </button>
            </p>
          ) : (
            <p>
              أول مرة تستخدم حكاية؟{' '}
              <button type="button" onClick={() => switchMode('signup')}>
                اعمل حساب جديد
              </button>
            </p>
          )}
        </div>

        <div className="auth-note">
          <ShieldCheck size={17} />
          <p>
            <strong>حساب محلي على الجهاز ده.</strong> مفيش سيرفر خارجي بيربط الحساب دلوقتي: بياناتك
            ومكتبتك محفوظين في المتصفح ده بس، ومش بيتزامنوا مع أجهزة تانية. لو مسحت بيانات المتصفح
            هتحتاج نسخة احتياطية من الإعدادات. عايز تجرّب الأول؟ اقفل النافذة وكمّل كضيف — ومسودة
            الضيف بتتضم لمكتبتك أول ما تسجّل دخول.
          </p>
        </div>
      </div>
    </Modal>
  );
}

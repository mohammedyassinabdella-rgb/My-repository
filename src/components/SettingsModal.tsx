import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  BadgeCheck,
  Check,
  Database,
  Download,
  Flame,
  LogIn,
  LogOut,
  Minus,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Target,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { Modal } from './Modal';
import { useLibrary } from '../context/LibraryContext';

const GOAL_PRESETS = [4, 8, 12, 20];

export function SettingsModal() {
  const {
    state,
    stats,
    goal,
    settingsOpen,
    closeSettings,
    updateProfile,
    setMonthlyGoal,
    toggleTheme,
    resetDemo,
    clearAll,
    exportData,
    importData,
    pushToast,
    user,
    openAuth,
    signOut,
  } = useLibrary();

  const [name, setName] = useState(state.profile.name);
  const [nameSaved, setNameSaved] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'clear' | null>(null);
  const [importing, setImporting] = useState(false);

  const confirmTimer = useRef<number | null>(null);
  const nameTimer = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!settingsOpen) {
      wasOpen.current = false;
      return;
    }
    // Fresh open → reset transient state; profile changes (reset/import) → keep the input in sync.
    if (!wasOpen.current) {
      setConfirm(null);
      setNameSaved(false);
    }
    setName(state.profile.name);
    wasOpen.current = true;
  }, [settingsOpen, state.profile.name]);

  useEffect(() => {
    return () => {
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
      if (nameTimer.current) window.clearTimeout(nameTimer.current);
    };
  }, []);

  const commitName = () => {
    const clean = name.trim();
    if (!clean || clean === state.profile.name) {
      if (!clean) setName(state.profile.name);
      return;
    }
    updateProfile(clean);
    setNameSaved(true);
    if (nameTimer.current) window.clearTimeout(nameTimer.current);
    nameTimer.current = window.setTimeout(() => setNameSaved(false), 2200);
  };

  const askConfirm = (kind: 'reset' | 'clear') => {
    if (confirm === kind) {
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
      setConfirm(null);
      if (kind === 'reset') resetDemo();
      else clearAll();
      return;
    }
    setConfirm(kind);
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    confirmTimer.current = window.setTimeout(() => setConfirm(null), 4500);
  };

  const handleExport = () => {
    try {
      const blob = new Blob([exportData()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hekaya-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      pushToast('اتنزلت نسخة احتياطية من مكتبتك 💾');
    } catch {
      pushToast('مقدرناش ننزّل النسخة الاحتياطية. جرّب تاني.', { tone: 'warn' });
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const result = importData(text);
      pushToast(result.message, { tone: result.ok ? 'success' : 'warn', duration: 5200 });
      if (result.ok) setConfirm(null);
    } catch {
      pushToast('مقدرناش نقرأ الملف ده. تأكد إنه ملف JSON صالح.', { tone: 'warn' });
    } finally {
      setImporting(false);
    }
  };

  const decGoal = () => setMonthlyGoal(Math.max(1, state.monthlyGoal - 1));
  const incGoal = () => setMonthlyGoal(Math.min(200, state.monthlyGoal + 1));

  return (
    <Modal
      open={settingsOpen}
      onClose={closeSettings}
      size="md"
      ariaLabel="الإعدادات"
      layer={210}
      className="settings-panel"
    >
      <div className="settings">
        <header className="settings-head">
          <span className="icon-badge gold">
            <Target size={21} />
          </span>
          <div>
            <h2>الإعدادات</h2>
            <p>
              مكتبتك فيها <strong className="num">{stats.total}</strong> حكاية · <strong className="num">{stats.doneBooks + stats.doneScreen}</strong> خلصتها · وهدفك الشهري <strong className="num">{state.monthlyGoal}</strong>
            </p>
          </div>
        </header>

        <div className="settings-body">
          {/* Account */}
          <section className="settings-section card settings-account">
            <div className="settings-row">
              <span className={`icon-badge sm ${user ? 'green' : 'gold'}`}>
                {user ? <BadgeCheck size={17} /> : <UserRound size={17} />}
              </span>
              <div className="settings-copy">
                <h3>{user ? `حسابك: ${state.profile.name}` : 'إنت دلوقتي بتستخدم حكاية كضيف'}</h3>
                {user ? (
                  <p>
                    مسجّل دخول بالإيميل <strong dir="ltr">{user.email}</strong> · حساب محلي على الجهاز ده بس،
                    مش متزامن مع أي سيرفر.
                  </p>
                ) : (
                  <p>
                    مسودتك محفوظة على الجهاز ده بس. اعمل حساب محلي عشان مكتبتك تبقى ليك لوحدك، وأي حكاية
                    ضفتها كضيف هتتضم لحسابك أول ما تسجّل — من غير ما تغيّر أي حاجة موجودة عندك.
                  </p>
                )}
              </div>
            </div>
            <div className="settings-account-actions">
              {user ? (
                <>
                  <span className="settings-account-note">
                    <ShieldCheck size={14} /> كلمة السر محفوظة مشفّرة محليًا (PBKDF2)
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      closeSettings();
                      signOut();
                    }}
                  >
                    <LogOut size={15} /> تسجيل الخروج
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      closeSettings();
                      openAuth('signin');
                    }}
                  >
                    <LogIn size={15} /> عندي حساب — دخول
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      closeSettings();
                      openAuth('signup');
                    }}
                  >
                    <UserPlus size={15} /> اعمل حساب محلي
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Profile */}
          <section className="settings-section card">
            <div className="settings-row">
              <span className="icon-badge violet sm">
                <UserRound size={17} />
              </span>
              <div className="settings-copy">
                <h3>اسمك في المكتبة</h3>
                <p>هنستخدمه في الترحيب بيك وكل ما تفتح حكاية.</p>
              </div>
            </div>
            <div className="settings-control settings-name-row">
              <div className="input-wrap">
                <UserRound size={17} className="input-icon" />
                <input
                  className="input"
                  type="text"
                  value={name}
                  maxLength={30}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameSaved(false);
                  }}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  placeholder="اكتب اسمك…"
                  aria-label="اسمك"
                />
              </div>
              <button type="button" className="btn btn-soft btn-sm" onClick={commitName} disabled={!name.trim() || name.trim() === state.profile.name}>
                {nameSaved ? (
                  <>
                    <Check size={15} /> اتحفظ
                  </>
                ) : (
                  'احفظ الاسم'
                )}
              </button>
            </div>
          </section>

          {/* Monthly goal */}
          <section className="settings-section card">
            <div className="settings-row">
              <span className="icon-badge gold sm">
                <Flame size={17} />
              </span>
              <div className="settings-copy">
                <h3>هدف الشهر</h3>
                <p>
                  كم حكاية عايز تخلّص في الشهر؟ دلوقتي خلّصت <strong className="num">{goal.doneThisMonth}</strong> في {goal.monthName}.
                </p>
              </div>
            </div>
            <div className="settings-control settings-goal">
              <div className="goal-stepper">
                <button type="button" className="btn btn-icon sm" onClick={decGoal} disabled={state.monthlyGoal <= 1} aria-label="قلل الهدف">
                  <Minus size={16} />
                </button>
                <span className="goal-stepper-value">
                  <strong className="num">{state.monthlyGoal}</strong>
                  <em>حكاية / شهر</em>
                </span>
                <button type="button" className="btn btn-icon sm" onClick={incGoal} disabled={state.monthlyGoal >= 200} aria-label="زود الهدف">
                  <Plus size={16} />
                </button>
              </div>
              <div className="goal-presets">
                {GOAL_PRESETS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`chip chip-mini ${state.monthlyGoal === g ? 'active' : ''}`}
                    onClick={() => setMonthlyGoal(g)}
                  >
                    <span className="num">{g}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Theme */}
          <section className="settings-section card">
            <div className="settings-row">
              <span className="icon-badge teal sm">
                <Palette size={17} />
              </span>
              <div className="settings-copy">
                <h3>المظهر</h3>
                <p>اختار المود اللي يريّح عينك — المكتبة الداكنة ولا الصفحة الفاتحة.</p>
              </div>
            </div>
            <div className="theme-cards" role="radiogroup" aria-label="وضع الألوان">
              <button
                type="button"
                role="radio"
                aria-checked={state.theme === 'dark'}
                className={`theme-card dark ${state.theme === 'dark' ? 'active' : ''}`}
                onClick={() => {
                  if (state.theme !== 'dark') toggleTheme();
                }}
              >
                <span className="theme-preview" aria-hidden="true">
                  <i className="tp-side" />
                  <i className="tp-main">
                    <b />
                    <b />
                  </i>
                  <i className="tp-covers">
                    <u />
                    <u />
                    <u />
                  </i>
                </span>
                <span className="theme-card-label">
                  <Moon size={15} /> المكتبة الداكنة
                  {state.theme === 'dark' ? <Check size={15} className="theme-check" /> : null}
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={state.theme === 'light'}
                className={`theme-card light ${state.theme === 'light' ? 'active' : ''}`}
                onClick={() => {
                  if (state.theme !== 'light') toggleTheme();
                }}
              >
                <span className="theme-preview" aria-hidden="true">
                  <i className="tp-side" />
                  <i className="tp-main">
                    <b />
                    <b />
                  </i>
                  <i className="tp-covers">
                    <u />
                    <u />
                    <u />
                  </i>
                </span>
                <span className="theme-card-label">
                  <Sun size={15} /> الصفحة الفاتحة
                  {state.theme === 'light' ? <Check size={15} className="theme-check" /> : null}
                </span>
              </button>
            </div>
          </section>

          {/* Data */}
          <section className="settings-section card">
            <div className="settings-row">
              <span className="icon-badge rose sm">
                <Database size={17} />
              </span>
              <div className="settings-copy">
                <h3>بياناتك ونسخ الاحتياطي</h3>
                <p>
                  كل حاجة محفوظة على جهازك بس —{' '}
                  {user ? `في مكتبة حسابك (${user.email}) لوحده.` : 'في مسودة الضيف دي لوحدها.'}{' '}
                  صدّر نسخة احتياطية أو استوردها في أي وقت.
                </p>
              </div>
            </div>
            <div className="settings-data-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleExport}>
                <Download size={15} /> صدّر نسخة احتياطية
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={importing}
              >
                <Upload size={15} /> {importing ? 'بيستورد…' : 'استورد نسخة'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => void handleImportFile(e)}
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
            <div className="settings-danger">
              <div className="settings-danger-head">
                <span>منطقة الخطر</span>
                <em>الخطوتين دول مش بيرجعوا، خد بالك.</em>
              </div>
              <div className="settings-danger-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${confirm === 'reset' ? 'btn-soft' : 'btn-ghost'}`}
                  onClick={() => askConfirm('reset')}
                >
                  {confirm === 'reset' ? (
                    <>
                      <Check size={15} /> أيوة رجّع الديمو
                    </>
                  ) : (
                    <>
                      <RefreshCw size={15} /> رجّع مكتبة الديمو
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${confirm === 'clear' ? 'btn-danger-soft confirming' : 'btn-danger-soft'}`}
                  onClick={() => askConfirm('clear')}
                >
                  {confirm === 'clear' ? (
                    <>
                      <Trash2 size={15} /> أيوة امسح كل حاجة
                    </>
                  ) : (
                    <>
                      <Trash2 size={15} /> امسح المكتبة كلها
                    </>
                  )}
                </button>
              </div>
              {confirm ? (
                <p className="settings-confirm-note" role="status">
                  {confirm === 'clear'
                    ? `اضغط تاني عشان نمسح كل الكتب والأفلام والمسلسلات والملاحظات من ${user ? 'مكتبة حسابك' : 'مسودة الضيف'} — باقي الحسابات مش هيتأثروا. لسه فيه فرصة تتراجع!`
                    : `اضغط تاني عشان نرجّع مكتبة الديمو الأصلية ${user ? 'لحسابك' : 'للضيف'} ونمسح تعديلاتك.`}
                </p>
              ) : null}
            </div>
          </section>
        </div>

        <footer className="settings-foot">
          <span className="settings-foot-note">
            <Check size={14} /> التعديلات بتتحفظ لوحدها على جهازك
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={closeSettings}>
            تمام، اقفل
          </button>
        </footer>
      </div>
    </Modal>
  );
}

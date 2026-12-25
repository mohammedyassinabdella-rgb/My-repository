import { Download, Flame, LogIn, Moon, Plus, Search, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo } from './Logo';
import { useLibrary } from '../context/LibraryContext';
import { initialOf } from '../lib/format';
import type { Route } from '../types';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function Topbar({ route }: { route: Route }) {
  const { state, streak, openQuickSearch, openSettings, openCustomAdd, toggleTheme, user, openAuth } = useLibrary();
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const defaultType = route === 'screen' ? 'movie' : 'book';

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(isStandalone);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setInstallHelpOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      setInstallHelpOpen((open) => !open);
      return;
    }
    setInstallHelpOpen(false);
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    if (choice.outcome === 'accepted') setInstalled(true);
  };

  return (
    <header className="topbar">
      <a href="#/" className="topbar-brand" aria-label="حكاية — الصفحة الرئيسية">
        <Logo compact />
        <span>حكاية</span>
      </a>

      <button type="button" className="topbar-search" onClick={openQuickSearch} aria-label="افتح البحث السريع">
        <Search size={18} />
        <span className="topbar-search-text">دوّر على كتاب، فيلم، أو مسلسل…</span>
        <span className="kbd topbar-kbd">Ctrl K</span>
      </button>

      <div className="topbar-actions">
        <span className="streak-chip" title="سلسلة النشاط اليومية">
          <Flame size={15} fill="currentColor" strokeWidth={1.5} />
          <span className="num">{streak}</span>
          <span className="streak-chip-label">{streak === 1 ? 'يوم' : 'أيام'}</span>
        </span>

        {!installed ? (
          <div className="topbar-install-wrap">
            <button
              type="button"
              className="btn btn-soft btn-sm topbar-install"
              onClick={() => void handleInstall()}
              aria-expanded={installHelpOpen}
              aria-label="ثبّت تطبيق حكاية على جهازك"
              title="ثبّت حكاية على جهازك"
            >
              <Download size={16} />
              <span>ثبّت التطبيق</span>
            </button>
            {installHelpOpen ? (
              <div className="topbar-install-help" role="status">
                <button type="button" className="topbar-install-help-close" onClick={() => setInstallHelpOpen(false)} aria-label="إغلاق">
                  <X size={15} />
                </button>
                <strong>ثبّت حكاية على جهازك</strong>
                <span>من قائمة المتصفح ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</span>
              </div>
            ) : null}
          </div>
        ) : null}

        <button type="button" className="topbar-search-mobile btn btn-icon" onClick={openQuickSearch} aria-label="البحث السريع">
          <Search size={19} />
        </button>

        <button type="button" className="btn btn-soft btn-sm topbar-add" onClick={() => openCustomAdd(defaultType)}>
          <Plus size={16} />
          <span className="add-label">أضف حكاية</span>
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={toggleTheme}
          aria-label={state.theme === 'dark' ? 'فعّل الوضع الفاتح' : 'فعّل الوضع الداكن'}
          title={state.theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
        >
          {state.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {user ? null : (
          <button
            type="button"
            className="btn btn-ghost btn-sm topbar-auth"
            onClick={() => openAuth('signin')}
            title="سجّل الدخول أو اعمل حساب محلي"
          >
            <LogIn size={15} />
            <span className="topbar-auth-label">دخول</span>
          </button>
        )}

        <button
          type="button"
          className={`topbar-avatar ${user ? 'is-user' : ''}`}
          onClick={openSettings}
          aria-label={user ? `حساب ${state.profile.name} والإعدادات` : 'الإعدادات — وضع الضيف'}
          title={user ? `${state.profile.name} · ${user.email}` : `${state.profile.name} · ضيف`}
        >
          {initialOf(state.profile.name)}
        </button>
      </div>
    </header>
  );
}

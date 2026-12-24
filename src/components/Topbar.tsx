import { Flame, LogIn, Moon, Plus, Search, Sun } from 'lucide-react';
import { Logo } from './Logo';
import { useLibrary } from '../context/LibraryContext';
import { initialOf } from '../lib/format';
import type { Route } from '../types';

export function Topbar({ route }: { route: Route }) {
  const { state, streak, openQuickSearch, openSettings, openCustomAdd, toggleTheme, user, openAuth } = useLibrary();
  const defaultType = route === 'screen' ? 'movie' : 'book';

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

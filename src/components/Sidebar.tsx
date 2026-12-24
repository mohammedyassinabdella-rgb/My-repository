import {
  BadgeCheck,
  BookOpen,
  Clapperboard,
  Flame,
  LayoutDashboard,
  LogIn,
  LogOut,
  PlusCircle,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { Logo } from './Logo';
import { useLibrary } from '../context/LibraryContext';
import { initialOf, startOfDay } from '../lib/format';
import type { Route } from '../types';

export function Sidebar({ route }: { route: Route }) {
  const {
    state,
    stats,
    streak,
    openQuickSearch,
    openSettings,
    openCustomAdd,
    user,
    openAuth,
    signOut,
  } = useLibrary();

  const bookCount = state.items.filter((i) => i.mediaType === 'book').length;
  const screenCount = state.items.filter((i) => i.mediaType !== 'book').length;

  // Last 7 days activity dots (oldest → today).
  const today = startOfDay(Date.now());
  const activeDays = new Set(state.activity.map((a) => startOfDay(a.at)));
  const week = Array.from({ length: 7 }, (_, i) => activeDays.has(today - (6 - i) * 86400000));

  return (
    <aside className="sidebar">
      <div className="sidebar-inner">
        <a href="#/" className="side-brand" aria-label="حكاية — الصفحة الرئيسية">
          <Logo />
        </a>

        <div className="side-label">مكتبتك</div>
        <nav className="side-nav" aria-label="أقسام المكتبة">
          <a href="#/overview" className={`side-link ${route === 'overview' ? 'active' : ''}`} aria-current={route === 'overview' ? 'page' : undefined}>
            <span className="side-ico">
              <LayoutDashboard size={19} />
            </span>
            <span>نظرة عامة</span>
          </a>
          <a href="#/books" className={`side-link ${route === 'books' ? 'active' : ''}`} aria-current={route === 'books' ? 'page' : undefined}>
            <span className="side-ico">
              <BookOpen size={19} />
            </span>
            <span>الكتب والروايات</span>
            <span className="side-count num">{bookCount}</span>
          </a>
          <a href="#/screen" className={`side-link ${route === 'screen' ? 'active' : ''}`} aria-current={route === 'screen' ? 'page' : undefined}>
            <span className="side-ico">
              <Clapperboard size={19} />
            </span>
            <span>الأفلام والمسلسلات</span>
            <span className="side-count num">{screenCount}</span>
          </a>
        </nav>

        <div className="side-label">اختصارات</div>
        <div className="side-nav">
          <button type="button" className="side-action" onClick={openQuickSearch}>
            <Search size={17} />
            <span>البحث السريع</span>
            <span className="side-kbd num">⌘K</span>
          </button>
          <button type="button" className="side-action" onClick={() => openCustomAdd('book')}>
            <PlusCircle size={17} />
            <span>أضف حكاية يدويًا</span>
          </button>
          <button type="button" className="side-action" onClick={openSettings}>
            <Settings size={17} />
            <span>الإعدادات</span>
          </button>
        </div>

        <div className="side-spacer" />

        <div className="side-streak">
          <div className="side-streak-head">
            <span className={`streak-flame ${streak > 0 ? '' : 'idle'}`}>
              <Flame size={17} fill="currentColor" strokeWidth={1.5} />
            </span>
            <div>
              <strong>
                {streak > 0 ? (
                  <>
                    <span className="num">{streak}</span> {streak === 1 ? 'يوم' : streak === 2 ? 'يومين' : 'أيام'} ورا بعض
                  </>
                ) : (
                  'ابدأ سلسلتك النهاردة'
                )}
              </strong>
              <span>{streak > 0 ? 'كمّل على نفس الوتيرة 🔥' : 'أي حكاية تعلّمها بتفتح يوم'}</span>
            </div>
          </div>
          <div className="side-week" aria-hidden="true">
            {week.map((on, i) => (
              <i key={i} className={on ? 'on' : ''} />
            ))}
          </div>
        </div>

        <div className="side-account">
          <button type="button" className="side-user" onClick={openSettings} title={user ? user.email : 'مسودة الضيف محفوظة على الجهاز ده'}>
            <span className="side-avatar">{initialOf(state.profile.name)}</span>
            <span className="side-user-text">
              <strong>{state.profile.name}</strong>
              <span>
                {user ? (
                  <>
                    <BadgeCheck size={11} /> حساب محلي · {stats.total} حكاية
                  </>
                ) : (
                  <>
                    <Sparkles size={11} /> ضيف · {stats.total} حكاية
                  </>
                )}
              </span>
            </span>
            <Settings size={16} />
          </button>
          {user ? (
            <button type="button" className="side-auth-action" onClick={signOut}>
              <LogOut size={14} /> تسجيل الخروج
            </button>
          ) : (
            <button type="button" className="side-auth-action primary" onClick={() => openAuth('signin')}>
              <LogIn size={14} /> سجّل الدخول أو اعمل حساب
            </button>
          )}
        </div>

        <a href="#/" className="side-home">
          العودة للصفحة الرئيسية
        </a>
      </div>
    </aside>
  );
}

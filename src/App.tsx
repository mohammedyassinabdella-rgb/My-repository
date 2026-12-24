import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { AppShell } from './components/AppShell';
import { Showcase } from './pages/Showcase';
import { Overview } from './pages/Overview';
import { Books } from './pages/Books';
import { Screen } from './pages/Screen';
import { QuickSearch } from './components/QuickSearch';
import { DetailModal } from './components/DetailModal';
import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';
import { AddCustomModal } from './components/AddCustomModal';
import { Toasts } from './components/Toasts';
import { CelebrationLayer } from './components/CelebrationLayer';
import type { Route } from './types';

function parseHash(): Route {
  const clean = window.location.hash
    .replace(/^#\/?/, '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .toLowerCase();
  if (clean === 'overview') return 'overview';
  if (clean === 'books') return 'books';
  if (clean === 'screen') return 'screen';
  return 'showcase';
}

const TITLES: Record<Route, string> = {
  showcase: 'حكاية — كل حكاية عشتها ليها مكان هنا',
  overview: 'نظرة عامة · حكاية',
  books: 'الكتب والروايات · حكاية',
  screen: 'الأفلام والمسلسلات · حكاية',
};

function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash());

  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    document.title = TITLES[route];
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [route]);

  return route;
}

function AppRoutes() {
  const route = useHashRoute();
  const reduce = useReducedMotion();
  const { quickOpen, openQuickSearch, closeQuickSearch, detailId, settingsOpen, customOpen, authOpen } = useLibrary();
  const anyModalOpen = quickOpen || Boolean(detailId) || settingsOpen || customOpen !== null || authOpen;

  // Global shortcuts: Ctrl/Cmd+K toggles quick search, "/" opens it when not typing.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (quickOpen) closeQuickSearch();
        else openQuickSearch();
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName?.toLowerCase();
        const typing =
          tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(el?.isContentEditable);
        if (!typing && !anyModalOpen) {
          e.preventDefault();
          openQuickSearch();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickOpen, openQuickSearch, closeQuickSearch, anyModalOpen]);

  const isApp = route !== 'showcase';
  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        {isApp ? (
          <motion.div
            key="app"
            className="route-fade"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease }}
          >
            <AppShell route={route}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={route}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.26, ease }}
                >
                  {route === 'overview' ? <Overview /> : route === 'books' ? <Books /> : <Screen />}
                </motion.div>
              </AnimatePresence>
            </AppShell>
          </motion.div>
        ) : (
          <motion.div
            key="showcase"
            initial={false}
            animate={{ opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={{ duration: 0.26, ease }}
          >
            <Showcase />
          </motion.div>
        )}
      </AnimatePresence>

      <QuickSearch />
      <DetailModal />
      <SettingsModal />
      <AuthModal />
      <AddCustomModal />
      <Toasts />
      <CelebrationLayer />
    </>
  );
}

export default function App() {
  return (
    <LibraryProvider>
      <AppRoutes />
    </LibraryProvider>
  );
}

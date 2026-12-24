import { BookOpen, Clapperboard, Home, LayoutDashboard } from 'lucide-react';
import type { Route } from '../types';

const ITEMS: Array<{ route: Route; href: string; label: string; icon: typeof Home }> = [
  { route: 'showcase', href: '#/', label: 'الرئيسية', icon: Home },
  { route: 'overview', href: '#/overview', label: 'نظرة عامة', icon: LayoutDashboard },
  { route: 'books', href: '#/books', label: 'الكتب', icon: BookOpen },
  { route: 'screen', href: '#/screen', label: 'شاشة', icon: Clapperboard },
];

export function MobileNav({ route }: { route: Route }) {
  return (
    <nav className="mobile-nav" aria-label="التنقل السريع">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.route === route;
        return (
          <a
            key={item.route}
            href={item.href}
            className={active ? 'active' : ''}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={20} />
            <span>{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

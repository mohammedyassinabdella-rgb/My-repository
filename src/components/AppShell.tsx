import type { ReactNode } from 'react';
import { Backdrop } from './Backdrop';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import type { Route } from '../types';

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  return (
    <div className="app-shell">
      <Backdrop />
      <Sidebar route={route} />
      <div className="app-main">
        <Topbar route={route} />
        <main className="app-content">{children}</main>
      </div>
      <MobileNav route={route} />
    </div>
  );
}

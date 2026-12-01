import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from '../components/Header';
import { Sidebar } from '../components/Sidebar';
import { useHealth } from '../hooks/useHealth';

export function AppLayout() {
  const [navigationOpen, setNavigationOpen] = useState(false);
  const health = useHealth();

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-950">
      <Sidebar open={navigationOpen} onClose={() => setNavigationOpen(false)} />
      <div className="min-w-0 lg:pl-72">
        <Header
          systemStatus={health.status}
          onOpenNavigation={() => setNavigationOpen(true)}
        />
        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
          <Outlet context={{ health }} />
        </main>
      </div>
    </div>
  );
}

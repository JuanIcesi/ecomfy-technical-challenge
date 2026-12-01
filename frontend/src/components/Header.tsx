import { Menu } from 'lucide-react';
import type { SystemStatus as SystemStatusValue } from '../types/api';
import { SystemStatus } from './SystemStatus';

interface HeaderProps {
  systemStatus: SystemStatusValue;
  onOpenNavigation: () => void;
}

export function Header({ systemStatus, onOpenNavigation }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-20 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenNavigation}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <p className="text-sm font-semibold text-slate-900">Operations</p>
          <p className="hidden text-xs text-slate-500 sm:block">
            Monitor routing readiness and agent availability
          </p>
        </div>
      </div>
      <SystemStatus status={systemStatus} compact />
    </header>
  );
}

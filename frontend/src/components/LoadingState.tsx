import { LoaderCircle } from 'lucide-react';

interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = 'Loading data' }: LoadingStateProps) {
  return (
    <div className="grid min-h-56 place-items-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm" role="status">
      <div>
        <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-blue-600" />
        <p className="mt-3 text-sm font-medium text-slate-700">{label}</p>
      </div>
    </div>
  );
}

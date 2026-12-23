
import { ShieldCheck } from 'lucide-react';

interface PadmavatiLogoProps {
  collapsed?: boolean;
  light?: boolean;
}

export default function PadmavatiLogo({
  collapsed = false,
  light = false,
}: PadmavatiLogoProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue text-white">
        <ShieldCheck size={25} strokeWidth={2.2} />
      </div>

      {!collapsed && (
        <div className="min-w-0">
          <h1 className={`text-lg font-bold ${light ? 'text-white' : 'text-navy'}`}>
            Padmavati
          </h1>
          <p className={`text-[10px] font-semibold uppercase tracking-widest ${light ? 'text-blue-200' : 'text-ink-muted'}`}>
            Admin Portal
          </p>
        </div>
      )}
    </div>
  );
}

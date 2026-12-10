import { LogIn, LogOut } from 'lucide-react';
import type { UserProfile } from '../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  isAuthenticated: boolean;
  profile: UserProfile | null;
  fallbackName?: string | null;
  authBusy?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function TopBar({
  isAuthenticated,
  profile,
  fallbackName,
  authBusy = false,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const displayName =
    profile?.displayName || fallbackName || 'Estudiante';

  return (
    <header className="shrink-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-6">
        <span className="font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Califica
        </span>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton />

          {isAuthenticated ? (
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {profile?.photoURL ? (
                  <img
                    src={profile.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-semibold shrink-0">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="hidden sm:block text-right min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate max-w-[180px]">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Sesión activa
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Salir
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#1D4ED8]" />
              {authBusy ? 'Conectando...' : 'Iniciar sesión con Google'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

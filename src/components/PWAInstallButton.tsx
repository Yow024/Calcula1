import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        return;
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Instalar en tu teléfono"
        aria-label="Instalar aplicación"
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'text-white bg-[#1D4ED8] hover:bg-[#1E40AF]'
            : 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Instalar app</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-sm rounded-xl bg-white border border-slate-200 p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="pwa-install-title"
                    className="font-display text-base font-semibold text-slate-900"
                  >
                    Instalar Califica
                  </h3>
                  <p className="text-xs text-slate-500">
                    Úsala como app en tu pantalla de inicio
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-sm text-slate-700 list-decimal pl-5">
                <li>
                  Abre esta página en <strong>Safari</strong>.
                </li>
                <li>
                  Toca el botón <strong>Compartir</strong> en la barra
                  inferior.
                </li>
                <li>
                  Selecciona <strong>Añadir a pantalla de inicio</strong>.
                </li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm text-slate-700">
                {isInIframe && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    Para instalarla en Android, ábrela primero directamente en{' '}
                    <strong>Google Chrome</strong> (fuera de la vista previa).
                  </p>
                )}
                <ol className="space-y-2 list-decimal pl-5">
                  <li>
                    Abre el enlace directo en <strong>Google Chrome</strong> en
                    tu Android.
                  </li>
                  <li>
                    Toca el menú <strong>(⋮)</strong> arriba a la derecha y
                    elige <strong>Instalar aplicación</strong> o{' '}
                    <strong>Agregar a la pantalla principal</strong>.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              {!isIOS && (
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Enlace copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar enlace
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { GRADE_SCALE_PRESETS } from '../lib/validation';

interface ScaleSettingsViewProps {
  defaultMaxGrade: number;
  defaultPassingGrade: number;
  onSaveDefaults: (maxGrade: number, passingGrade: number) => Promise<void>;
}

export function ScaleSettingsView({
  defaultMaxGrade,
  defaultPassingGrade,
  onSaveDefaults,
}: ScaleSettingsViewProps) {
  const [maxGrade, setMaxGrade] = useState(String(defaultMaxGrade));
  const [passingGrade, setPassingGrade] = useState(String(defaultPassingGrade));
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMaxGrade(String(defaultMaxGrade));
    setPassingGrade(String(defaultPassingGrade));
  }, [defaultMaxGrade, defaultPassingGrade]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(false);

    const parsedMax = Number(maxGrade);
    const parsedPass = Number(passingGrade);

    if (!Number.isFinite(parsedMax) || parsedMax <= 0 || parsedMax > 1000) {
      setErrorMsg('La nota máxima debe ser mayor a 0 y menor o igual a 1000.');
      return;
    }
    if (!Number.isFinite(parsedPass) || parsedPass < 0 || parsedPass > parsedMax) {
      setErrorMsg('La nota mínima aprobatoria debe estar entre 0 y la nota máxima.');
      return;
    }

    setSaving(true);
    try {
      await onSaveDefaults(parsedMax, parsedPass);
      setSavedNotice(true);
    } catch {
      setErrorMsg('No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
          Escalas predeterminadas
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Elige la escala de notas de tu universidad o colegio. Se aplicará por defecto cada vez que crees un curso nuevo.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Escalas rápidas
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {GRADE_SCALE_PRESETS.map((preset) => {
              const selected =
                Number(maxGrade) === preset.maxGrade &&
                Number(passingGrade) === preset.passingGrade;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setMaxGrade(String(preset.maxGrade));
                    setPassingGrade(String(preset.passingGrade));
                    setSavedNotice(false);
                  }}
                  className={`text-left p-3.5 rounded-lg border transition-colors ${
                    selected
                      ? 'border-[#1D4ED8] bg-blue-50/50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">
                    {preset.label}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {preset.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="pt-5 border-t border-slate-100 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Valores personalizados
          </h2>

          {errorMsg && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 p-3 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Escala predeterminada guardada en tu cuenta.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="default-max-grade"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Nota máxima
              </label>
              <input
                id="default-max-grade"
                type="number"
                step="0.1"
                min="1"
                max="1000"
                value={maxGrade}
                onChange={(e) => {
                  setMaxGrade(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
            <div>
              <label
                htmlFor="default-passing-grade"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Nota mínima aprobatoria
              </label>
              <input
                id="default-passing-grade"
                type="number"
                step="0.1"
                min="0"
                max={maxGrade || 1000}
                value={passingGrade}
                onChange={(e) => {
                  setPassingGrade(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {saving ? 'Guardando...' : 'Guardar preferencia'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

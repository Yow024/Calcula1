import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  LogIn,
  Plus,
  Trash2,
} from 'lucide-react';
import { computeCourseSummary } from '../lib/gradeMath';
import { GRADE_SCALE_PRESETS, roundTo } from '../lib/validation';

interface SandboxItem {
  id: string;
  name: string;
  weight: number;
  score: number | null;
}

interface LandingWorkspaceProps {
  onSignIn: () => void;
  authBusy: boolean;
  authError: string | null;
}

export function LandingWorkspace({
  onSignIn,
  authBusy,
  authError,
}: LandingWorkspaceProps) {
  const [sandboxItems, setSandboxItems] = useState<SandboxItem[]>([
    { id: 's1', name: 'Examen Uno', weight: 35, score: 16 },
    { id: 's2', name: 'Prácticas y Talleres', weight: 25, score: 17.5 },
    { id: 's3', name: 'Examen Final', weight: 40, score: null },
  ]);
  const [newName, setNewName] = useState('');
  const [newWeight, setNewWeight] = useState('');

  const summary = useMemo(
    () =>
      computeCourseSummary({ maxGrade: 20, passingGrade: 11 }, sandboxItems),
    [sandboxItems]
  );

  const handleAddSandboxItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const w = Number(newWeight || Math.max(0, summary.remainingWeight));
    if (!Number.isFinite(w) || w < 0 || w > 100) return;
    setSandboxItems((prev) => [
      ...prev,
      { id: `s_${Date.now()}`, name: clean, weight: roundTo(w, 1), score: null },
    ]);
    setNewName('');
    setNewWeight('');
  };

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 space-y-16">
      {/* 2-Column Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
          <div className="text-xs font-medium text-slate-500">
            Calculadora académica · Sesión sincronizada
          </div>

          <h1
            className="font-display text-4xl sm:text-5xl font-semibold text-slate-900 tracking-tight leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            Organiza tus cursos, define los pesos y calcula tus notas al instante
          </h1>

          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Crea cada curso de tu ciclo, agrega tus evaluaciones con su porcentaje exacto (como Examen Uno 35%) e ingresa la nota que obtuviste para saber cuánto llevas acumulado y qué necesitas para aprobar.
          </p>

          {authError && (
            <div className="p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {authError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              {authBusy ? 'Conectando...' : 'Continuar con Google'}
            </button>
            <span className="text-xs text-slate-500">
              Tu sesión se mantiene activa entre visitas
            </span>
          </div>
        </div>

        {/* Right: Live Interactive Preview */}
        <div
          id="prueba-interactiva"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
        >
          <div>
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">
                  Prueba rápida · Escala 0–20 · Mínima 11.0
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                  Ejemplo interactivo: Cálculo Diferencial
                </h2>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Nota acumulada</div>
                <div className="font-display text-2xl font-semibold text-slate-900 tabular-nums">
                  {summary.accumulatedScore.toFixed(2)}{' '}
                  <span className="font-mono text-sm font-normal text-slate-400">
                    / 20
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5">Evaluación</th>
                    <th className="py-2.5 px-3 text-right">Peso %</th>
                    <th className="py-2.5 px-3 text-right">Tu nota</th>
                    <th className="py-2.5 px-3 text-right">Aporte</th>
                    <th className="py-2.5 px-3 text-right">Quitar</th>
                  </tr>
                </thead>
                <tbody>
                  {sandboxItems.map((item) => {
                    const contrib =
                      item.score !== null
                        ? roundTo((item.score * item.weight) / 100, 2)
                        : null;
                    return (
                      <tr
                        key={item.id}
                        className="border-b border-slate-100 hover:bg-slate-50/60"
                      >
                        <td className="py-2.5 px-5 text-sm font-medium text-slate-900">
                          {item.name}
                        </td>
                        <td className="py-2.5 px-3 w-28">
                          <div className="relative">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.5"
                              value={item.weight}
                              aria-label={`Peso de ${item.name}`}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!Number.isFinite(v)) return;
                                setSandboxItems((prev) =>
                                  prev.map((it) =>
                                    it.id === item.id
                                      ? {
                                          ...it,
                                          weight: Math.min(Math.max(v, 0), 100),
                                        }
                                      : it
                                  )
                                );
                              }}
                              className="w-full pl-2 pr-6 py-1 text-sm font-mono tabular-nums text-right border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                            />
                            <span className="absolute right-2 top-1.5 text-xs font-mono text-slate-400">
                              %
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 w-32">
                          <input
                            type="number"
                            min="0"
                            max="20"
                            step="0.5"
                            value={item.score === null ? '' : item.score}
                            placeholder="Pendiente"
                            aria-label={`Nota de ${item.name}`}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setSandboxItems((prev) =>
                                prev.map((it) =>
                                  it.id === item.id
                                    ? {
                                        ...it,
                                        score:
                                          raw.trim() === ''
                                            ? null
                                            : Math.min(
                                                Math.max(Number(raw) || 0, 0),
                                                20
                                              ),
                                      }
                                    : it
                                )
                              );
                            }}
                            className="w-full px-2.5 py-1 text-sm font-mono tabular-nums text-right border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sm text-slate-800">
                          {contrib !== null ? `+${contrib.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSandboxItems((prev) =>
                                prev.filter((it) => it.id !== item.id)
                              )
                            }
                            aria-label={`Quitar ${item.name}`}
                            className="p-1 text-slate-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleAddSandboxItem}
              className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Laboratorio"
                className="flex-1 min-w-[140px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                placeholder={`${summary.remainingWeight}%`}
                className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Probar ítem
              </button>
            </form>
          </div>

          <div className="px-6 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-slate-600 tabular-nums">
              Peso total: <span className="font-mono font-semibold text-slate-900">{summary.totalWeight}%</span>
              <span aria-hidden="true" className="mx-2">·</span>
              {summary.alreadyPassed ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Curso aprobado con el puntaje actual
                </span>
              ) : summary.neededForPassing !== null ? (
                <span>
                  Necesitas{' '}
                  <strong className="font-mono text-[#1D4ED8]">
                    {summary.neededForPassing.toFixed(2)}
                  </strong>{' '}
                  en el {summary.ungradedWeight}% restante para llegar a 11.0
                </span>
              ) : (
                <span>Agrega evaluaciones para proyectar tu nota</span>
              )}
            </div>
            <span className="text-slate-400">
              Inicia sesión para guardar tus cursos
            </span>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Section */}
      <section
        id="como-funciona"
        className="pt-10 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-8"
      >
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900">
            01. Crea tus cursos
          </h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Configura el nombre del curso, tus créditos y la escala de evaluación que utiliza tu institución (0–20, 0–10, 0–100, 0–5 o 1–7).
          </p>
        </div>
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900">
            02. Define pesos por evaluación
          </h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Agrega exámenes, prácticas, proyectos o tareas con su porcentaje exacto. Visualiza al instante cuánto falta para completar el 100%.
          </p>
        </div>
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900">
            03. Ingresa notas y proyecta
          </h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Registra cada nota apenas te la entreguen y consulta tu promedio acumulado, además de la nota exacta requerida en lo que falta por rendir.
          </p>
        </div>
      </section>

      {/* Supported Scales */}
      <section
        id="escalas-compatibles"
        className="pt-10 border-t border-slate-200"
      >
        <h2 className="font-display text-xl font-semibold text-slate-900 mb-4">
          Escalas listas para usar
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {GRADE_SCALE_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="bg-white border border-slate-200 rounded-lg p-4"
            >
              <div className="font-mono text-sm font-semibold text-slate-900">
                {preset.label}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {preset.hint}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

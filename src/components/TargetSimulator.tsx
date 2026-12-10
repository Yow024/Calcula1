import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Save } from 'lucide-react';
import {
  computeCourseSummary,
  computeNeededForCustomTarget,
  type CourseData,
  type GradeItemData,
} from '../lib/gradeMath';
import { roundTo } from '../lib/validation';

interface TargetSimulatorProps {
  course: CourseData;
  items: GradeItemData[];
  onBackToLedger: () => void;
  onApplySimulatedScores: (
    updates: { itemId: string; score: number }[]
  ) => Promise<void>;
}

export function TargetSimulator({
  course,
  items,
  onBackToLedger,
  onApplySimulatedScores,
}: TargetSimulatorProps) {
  const [targetGrade, setTargetGrade] = useState(course.passingGrade);
  const [simulatedScores, setSimulatedScores] = useState<
    Record<string, number | null>
  >({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTargetGrade(course.passingGrade);
    const initial: Record<string, number | null> = {};
    items.forEach((it) => {
      initial[it.id] = it.score;
    });
    setSimulatedScores(initial);
  }, [course.id, course.passingGrade, items]);

  const baseSummary = useMemo(
    () => computeCourseSummary(course, items),
    [course, items]
  );

  const simulatedItems = useMemo(
    () =>
      items.map((it) => ({
        ...it,
        score:
          it.id in simulatedScores ? simulatedScores[it.id] : it.score,
      })),
    [items, simulatedScores]
  );

  const simSummary = useMemo(
    () => computeCourseSummary(course, simulatedItems),
    [course, simulatedItems]
  );

  const targetCalc = useMemo(
    () => computeNeededForCustomTarget(baseSummary, targetGrade, course.maxGrade),
    [baseSummary, targetGrade, course.maxGrade]
  );

  const pendingItems = items.filter((it) => it.score === null);

  const hasChanges = pendingItems.some(
    (it) => simulatedScores[it.id] !== null && simulatedScores[it.id] !== undefined
  );

  const handleReset = () => {
    const reset: Record<string, number | null> = {};
    items.forEach((it) => {
      reset[it.id] = it.score;
    });
    setSimulatedScores(reset);
    setTargetGrade(course.passingGrade);
  };

  const handleFillNeeded = () => {
    if (targetCalc.needed === null) return;
    const clamped = Math.min(targetCalc.needed, course.maxGrade);
    const next: Record<string, number | null> = { ...simulatedScores };
    pendingItems.forEach((it) => {
      next[it.id] = roundTo(clamped, 2);
    });
    setSimulatedScores(next);
  };

  const handleSaveSimulation = async () => {
    const updates = pendingItems
      .filter(
        (it) =>
          simulatedScores[it.id] !== null &&
          simulatedScores[it.id] !== undefined
      )
      .map((it) => ({
        itemId: it.id,
        score: Number(simulatedScores[it.id]),
      }));
    if (updates.length === 0) return;

    setSaving(true);
    try {
      await onApplySimulatedScores(updates);
      onBackToLedger();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <button
            type="button"
            onClick={onBackToLedger}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver al curso
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
            Simulador de meta — {course.name}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Calcula qué nota necesitas en tus evaluaciones pendientes sin modificar tus calificaciones guardadas.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reiniciar simulación
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Target Grade Slider */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <label
                htmlFor="target-grade-slider"
                className="text-sm font-semibold text-slate-900"
              >
                Nota final deseada
              </label>
              <span className="font-mono text-lg font-semibold text-[#1D4ED8] tabular-nums">
                {targetGrade.toFixed(1)} / {course.maxGrade}
              </span>
            </div>

            <input
              id="target-grade-slider"
              type="range"
              min="0"
              max={course.maxGrade}
              step={course.maxGrade >= 50 ? '1' : '0.5'}
              value={targetGrade}
              onChange={(e) => setTargetGrade(Number(e.target.value))}
              className="w-full accent-[#1D4ED8] cursor-pointer"
            />
            <div className="flex justify-between text-xs font-mono text-slate-400 tabular-nums mt-1">
              <span>0</span>
              <span>Mín. {course.passingGrade}</span>
              <span>{course.maxGrade}</span>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 space-y-3">
            <div className="text-xs font-medium text-slate-500">
              Resultado requerido en el {baseSummary.ungradedWeight}% pendiente
            </div>
            {targetCalc.alreadyMet ? (
              <div className="flex items-center gap-2 text-emerald-700 font-medium text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Ya superaste esta meta con tus {baseSummary.accumulatedScore.toFixed(2)} pts acumulados.
                </span>
              </div>
            ) : targetCalc.needed !== null ? (
              <div>
                <div className="font-display text-3xl font-semibold text-slate-900 tabular-nums">
                  {targetCalc.needed.toFixed(2)}{' '}
                  <span className="font-mono text-sm font-normal text-slate-500">
                    / {course.maxGrade}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5">
                  {targetCalc.achievable
                    ? `Necesitas promediar ${targetCalc.needed.toFixed(2)} en las evaluaciones pendientes.`
                    : `Esta meta supera la nota máxima (${course.maxGrade}).`}
                </p>
                {pendingItems.length > 0 && targetCalc.achievable && (
                  <button
                    type="button"
                    onClick={handleFillNeeded}
                    className="mt-3 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                  >
                    Rellenar pendientes con {Math.min(targetCalc.needed, course.maxGrade).toFixed(2)}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                No queda porcentaje pendiente por calificar.
              </p>
            )}
          </div>
        </div>

        {/* Right: What-If Sliders for Pending Evaluations */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Prueba tus notas pendientes
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mueve los controles para ver cómo cambia tu nota final proyectada.
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Nota proyectada</div>
                <div
                  className={`font-display text-2xl font-semibold tabular-nums ${
                    simSummary.accumulatedScore >= course.passingGrade
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {simSummary.accumulatedScore.toFixed(2)} / {course.maxGrade}
                </div>
              </div>
            </div>

            {pendingItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Todas las evaluaciones de este curso ya tienen nota registrada.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-2">
                {pendingItems.map((item) => {
                  const currentVal =
                    simulatedScores[item.id] ?? null;
                  return (
                    <div key={item.id} className="py-4 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-sm font-medium text-slate-900">
                          {item.name}{' '}
                          <span className="text-xs font-mono text-slate-500">
                            ({item.weight}%)
                          </span>
                        </div>
                        <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                          {currentVal === null
                            ? 'Sin asignar'
                            : `${currentVal.toFixed(1)} / ${course.maxGrade}`}
                        </div>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max={course.maxGrade}
                        step={course.maxGrade >= 50 ? '1' : '0.5'}
                        value={currentVal ?? 0}
                        aria-label={`Nota simulada para ${item.name}`}
                        onChange={(e) =>
                          setSimulatedScores((prev) => ({
                            ...prev,
                            [item.id]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#1D4ED8] cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {hasChanges && (
            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSimulation}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Guardando...' : 'Guardar estas notas en el curso'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Scale,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  computeCourseSummary,
  type CourseData,
  type GradeItemData,
} from '../lib/gradeMath';
import { BLUEPRINT_LIMITS, roundTo } from '../lib/validation';

interface CourseLedgerProps {
  course: CourseData;
  items: GradeItemData[];
  loadingItems: boolean;
  onEditCourse: () => void;
  onDeleteCourse: () => Promise<void>;
  onAddItem: (payload: {
    name: string;
    weight: number;
    score: number | null;
  }) => Promise<void>;
  onUpdateItemDetails: (
    itemId: string,
    details: { name: string; weight: number; order: number }
  ) => Promise<void>;
  onUpdateItemScore: (itemId: string, score: number | null) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onBalanceWeights: () => Promise<void>;
  onOpenSimulator: () => void;
}

interface GradeRowProps {
  item: GradeItemData;
  maxGrade: number;
  onCommitDetails: (
    itemId: string,
    details: { name: string; weight: number; order: number }
  ) => Promise<void>;
  onCommitScore: (itemId: string, score: number | null) => Promise<void>;
  onDraftChange: (
    itemId: string,
    draft: { weight: number; score: number | null } | null
  ) => void;
  onDelete: (itemId: string) => Promise<void>;
}

function GradeRow({
  item,
  maxGrade,
  onCommitDetails,
  onCommitScore,
  onDraftChange,
  onDelete,
}: GradeRowProps) {
  const [nameInput, setNameInput] = useState(item.name);
  const [weightInput, setWeightInput] = useState(String(item.weight));
  const [scoreInput, setScoreInput] = useState(
    item.score === null ? '' : String(item.score)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNameInput(item.name);
  }, [item.name]);

  useEffect(() => {
    setWeightInput(String(item.weight));
  }, [item.weight]);

  useEffect(() => {
    setScoreInput(item.score === null ? '' : String(item.score));
  }, [item.score]);

  const parsedWeight = useMemo(() => {
    const num = Number(weightInput);
    if (!Number.isFinite(num)) return item.weight;
    return Math.min(Math.max(num, 0), 100);
  }, [weightInput, item.weight]);

  const parsedScore = useMemo(() => {
    if (scoreInput.trim() === '') return null;
    const num = Number(scoreInput);
    if (!Number.isFinite(num)) return item.score;
    return Math.min(Math.max(num, 0), BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND);
  }, [scoreInput, item.score]);

  const contribution =
    parsedScore !== null ? roundTo((parsedScore * parsedWeight) / 100, 2) : null;
  const maxContribution = roundTo((maxGrade * parsedWeight) / 100, 2);

  const commitNameOrWeight = async () => {
    const cleanName = nameInput.trim().slice(0, BLUEPRINT_LIMITS.ITEM_NAME_MAX);
    const nextName = cleanName || item.name;
    if (!cleanName) {
      setNameInput(item.name);
    }
    const rawWeight = Number(weightInput);
    const nextWeight = Number.isFinite(rawWeight)
      ? roundTo(Math.min(Math.max(rawWeight, 0), 100), 2)
      : item.weight;
    setWeightInput(String(nextWeight));

    if (nextName !== item.name || nextWeight !== item.weight) {
      setSaving(true);
      try {
        await onCommitDetails(item.id, {
          name: nextName,
          weight: nextWeight,
          order: item.order,
        });
      } finally {
        setSaving(false);
        onDraftChange(item.id, null);
      }
    } else {
      onDraftChange(item.id, null);
    }
  };

  const commitScore = async () => {
    const trimmed = scoreInput.trim();
    let nextScore: number | null = null;
    if (trimmed !== '') {
      const raw = Number(trimmed);
      if (Number.isFinite(raw)) {
        nextScore = roundTo(
          Math.min(Math.max(raw, 0), BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND),
          2
        );
      } else {
        nextScore = item.score;
      }
    }
    setScoreInput(nextScore === null ? '' : String(nextScore));

    if (nextScore !== item.score) {
      setSaving(true);
      try {
        await onCommitScore(item.id, nextScore);
      } finally {
        setSaving(false);
        onDraftChange(item.id, null);
      }
    } else {
      onDraftChange(item.id, null);
    }
  };

  return (
    <tr className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
      <td className="py-2.5 px-4 min-w-[180px]">
        <input
          type="text"
          value={nameInput}
          maxLength={BLUEPRINT_LIMITS.ITEM_NAME_MAX}
          aria-label={`Nombre de evaluación ${item.name}`}
          onChange={(e) => setNameInput(e.target.value)}
          onBlur={commitNameOrWeight}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
          className="w-full px-2.5 py-1.5 text-sm font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:bg-white focus:border-[#1D4ED8] rounded-md focus:outline-none transition-colors"
        />
      </td>

      <td className="py-2.5 px-3 w-32">
        <div className="relative flex items-center">
          <input
            type="number"
            step="0.5"
            min="0"
            max="100"
            value={weightInput}
            aria-label={`Peso porcentual de ${item.name}`}
            onChange={(e) => {
              const val = e.target.value;
              setWeightInput(val);
              const n = Number(val);
              if (Number.isFinite(n)) {
                onDraftChange(item.id, {
                  weight: Math.min(Math.max(n, 0), 100),
                  score: parsedScore,
                });
              }
            }}
            onBlur={commitNameOrWeight}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-full pl-2.5 pr-7 py-1.5 text-sm font-mono tabular-nums text-right text-slate-900 bg-white border border-slate-200 focus:border-[#1D4ED8] rounded-md focus:outline-none"
          />
          <span className="absolute right-2.5 text-xs font-mono text-slate-400 pointer-events-none">
            %
          </span>
        </div>
      </td>

      <td className="py-2.5 px-3 w-40">
        <div className="relative flex items-center">
          <input
            type="number"
            step="0.1"
            min="0"
            max={maxGrade}
            value={scoreInput}
            placeholder="Sin nota"
            aria-label={`Nota obtenida en ${item.name}`}
            onChange={(e) => {
              const val = e.target.value;
              setScoreInput(val);
              if (val.trim() === '') {
                onDraftChange(item.id, { weight: parsedWeight, score: null });
              } else {
                const n = Number(val);
                if (Number.isFinite(n)) {
                  onDraftChange(item.id, {
                    weight: parsedWeight,
                    score: Math.min(
                      Math.max(n, 0),
                      BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND
                    ),
                  });
                }
              }
            }}
            onBlur={commitScore}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              }
            }}
            className={`w-full pl-2.5 pr-12 py-1.5 text-sm font-mono tabular-nums text-right rounded-md border focus:outline-none transition-colors ${
              parsedScore === null
                ? 'bg-slate-50 border-slate-200 text-slate-500 placeholder:text-slate-400 focus:bg-white focus:border-[#1D4ED8]'
                : 'bg-white border-slate-300 text-slate-900 font-medium focus:border-[#1D4ED8]'
            }`}
          />
          <span className="absolute right-2.5 text-xs font-mono tabular-nums text-slate-400 pointer-events-none">
            /{maxGrade}
          </span>
        </div>
      </td>

      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sm whitespace-nowrap">
        {contribution !== null ? (
          <span className="font-medium text-slate-900">
            +{contribution.toFixed(2)} pts
          </span>
        ) : (
          <span className="text-slate-400 text-xs">
            máx +{maxContribution.toFixed(2)}
          </span>
        )}
      </td>

      <td className="py-2.5 px-3 whitespace-nowrap">
        {saving ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            Guardando...
          </span>
        ) : parsedScore !== null ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            Calificada
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            Pendiente
          </span>
        )}
      </td>

      <td className="py-2.5 px-3 text-right">
        <button
          type="button"
          onClick={() => onDelete(item.id)}
          aria-label={`Eliminar evaluación ${item.name}`}
          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </td>
    </tr>
  );
}

export function CourseLedger({
  course,
  items,
  loadingItems,
  onEditCourse,
  onDeleteCourse,
  onAddItem,
  onUpdateItemDetails,
  onUpdateItemScore,
  onDeleteItem,
  onBalanceWeights,
  onOpenSimulator,
}: CourseLedgerProps) {
  const [drafts, setDrafts] = useState<
    Record<string, { weight: number; score: number | null }>
  >({});
  const [newName, setNewName] = useState('');
  const [newWeight, setNewWeight] = useState('');
  const [newScore, setNewScore] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingCourse, setDeletingCourse] = useState(false);

  useEffect(() => {
    setDrafts({});
    setConfirmDelete(false);
    setAddError(null);
  }, [course.id]);

  const effectiveItems = useMemo(
    () =>
      items.map((item) => {
        const draft = drafts[item.id];
        if (!draft) return item;
        return { ...item, weight: draft.weight, score: draft.score };
      }),
    [items, drafts]
  );

  const summary = useMemo(
    () => computeCourseSummary(course, effectiveItems),
    [course, effectiveItems]
  );

  const handleDraftChange = (
    itemId: string,
    draft: { weight: number; score: number | null } | null
  ) => {
    setDrafts((prev) => {
      if (draft === null) {
        if (!(itemId in prev)) return prev;
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: draft };
    });
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const trimmed = newName.trim();
    if (!trimmed) {
      setAddError('Ingresa el nombre de la evaluación (ej. Examen Uno).');
      return;
    }

    const parsedWeight = Number(
      newWeight.trim() === ''
        ? Math.max(0, summary.remainingWeight)
        : newWeight
    );
    if (!Number.isFinite(parsedWeight) || parsedWeight < 0 || parsedWeight > 100) {
      setAddError('El peso debe estar entre 0% y 100%.');
      return;
    }

    let parsedScore: number | null = null;
    if (newScore.trim() !== '') {
      const s = Number(newScore);
      if (!Number.isFinite(s) || s < 0 || s > BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND) {
        setAddError(`Ingresa una nota válida entre 0 y ${course.maxGrade}.`);
        return;
      }
      parsedScore = roundTo(s, 2);
    }

    setAdding(true);
    try {
      await onAddItem({
        name: trimmed,
        weight: roundTo(parsedWeight, 2),
        score: parsedScore,
      });
      setNewName('');
      setNewWeight('');
      setNewScore('');
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'No se pudo agregar la evaluación.'
      );
    } finally {
      setAdding(false);
    }
  };

  const weightStatusLabel =
    summary.totalWeight === 100
      ? 'Ponderación completa (100%)'
      : summary.totalWeight < 100
        ? `Falta asignar ${summary.remainingWeight}% para llegar al 100%`
        : `La suma excede el 100% por ${roundTo(summary.totalWeight - 100, 2)}%`;

  const statusMeta = {
    passing: {
      label: 'Aprobado con lo acumulado',
      colorClass: 'text-emerald-700',
      icon: CheckCircle2,
    },
    on_track: {
      label: 'En buen camino',
      colorClass: 'text-[#1D4ED8]',
      icon: TrendingUp,
    },
    at_risk: {
      label: 'Requiere mayor puntaje',
      colorClass: 'text-amber-700',
      icon: AlertCircle,
    },
    failed: {
      label: 'Debajo de la nota aprobatoria',
      colorClass: 'text-red-700',
      icon: AlertCircle,
    },
    empty: {
      label: 'Sin calificaciones registradas',
      colorClass: 'text-slate-500',
      icon: Clock,
    },
  }[summary.status];

  const StatusIcon = statusMeta.icon;

  return (
    <div className="space-y-6">
      {/* Course Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5 flex-wrap">
            {course.code && (
              <>
                <span className="font-mono font-medium text-slate-700">
                  {course.code}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {course.term && (
              <>
                <span>{course.term}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="tabular-nums">Escala 0–{course.maxGrade}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Mínima {course.passingGrade}
            </span>
            {course.credits > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{course.credits} créditos</span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
            {course.name}
          </h1>
          <div className={`inline-flex items-center gap-1.5 text-xs font-medium mt-2 ${statusMeta.colorClass}`}>
            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{statusMeta.label}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSimulator}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Simular meta
          </button>
          <button
            type="button"
            onClick={onEditCourse}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" />
            Editar curso
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Eliminar curso"
              className="p-2 text-slate-500 hover:text-red-600 bg-white border border-slate-200 rounded-lg hover:bg-red-50 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
              <span className="text-xs text-red-700 font-medium whitespace-nowrap">
                ¿Eliminar?
              </span>
              <button
                type="button"
                disabled={deletingCourse}
                onClick={async () => {
                  setDeletingCourse(true);
                  try {
                    await onDeleteCourse();
                  } finally {
                    setDeletingCourse(false);
                  }
                }}
                className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 whitespace-nowrap"
              >
                {deletingCourse ? '...' : 'Sí'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                No
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4-Column Summary Strip (Focal Anchor) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Nota acumulada
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-semibold text-slate-900 tabular-nums">
              {summary.accumulatedScore.toFixed(2)}
            </span>
            <span className="font-mono text-sm text-slate-400 tabular-nums">
              / {course.maxGrade}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.gradedWeight}% evaluado hasta ahora
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Promedio en lo evaluado
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.currentAverage !== null
                ? summary.currentAverage.toFixed(2)
                : '—'}
            </span>
            {summary.currentAverage !== null && (
              <span className="font-mono text-sm text-slate-400 tabular-nums">
                / {course.maxGrade}
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.gradedCount} de {summary.totalCount} evaluaciones
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Pesos definidos
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                summary.totalWeight === 100
                  ? 'text-emerald-700'
                  : summary.totalWeight > 100
                    ? 'text-red-700'
                    : 'text-slate-900'
              }`}
            >
              {summary.totalWeight}%
            </span>
            <span className="font-mono text-sm text-slate-400 tabular-nums">
              / 100%
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.totalWeight <= 100
              ? `${summary.remainingWeight}% disponible`
              : 'Ajusta los porcentajes'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Para aprobar ({course.passingGrade})
          </div>
          <div className="mt-1.5">
            {summary.alreadyPassed ? (
              <span className="font-mono text-xl font-semibold text-emerald-700">
                Meta cumplida
              </span>
            ) : summary.neededForPassing !== null ? (
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`font-mono text-2xl font-semibold tabular-nums ${
                    summary.impossibleToPass
                      ? 'text-red-700'
                      : 'text-[#1D4ED8]'
                  }`}
                >
                  {summary.neededForPassing.toFixed(2)}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  en {summary.ungradedWeight}% restante
                </span>
              </div>
            ) : (
              <span className="font-mono text-xl font-semibold text-red-700">
                No alcanzado
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.impossibleToPass
              ? `Supera el máximo (${course.maxGrade})`
              : `Máximo alcanzable: ${summary.projectedFinalIfMax.toFixed(2)}`}
          </div>
        </div>
      </div>

      {/* Weight Distribution Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            {summary.totalWeight === 100 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle
                className={`w-4 h-4 shrink-0 ${
                  summary.totalWeight > 100 ? 'text-red-600' : 'text-amber-600'
                }`}
              />
            )}
            <span>{weightStatusLabel}</span>
          </div>
          {items.length > 0 && summary.totalWeight !== 100 && summary.totalWeight > 0 && (
            <button
              type="button"
              onClick={onBalanceWeights}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1D4ED8] hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Scale className="w-3.5 h-3.5" />
              Normalizar pesos al 100%
            </button>
          )}
        </div>
        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${
              summary.totalWeight > 100
                ? 'bg-red-600'
                : summary.totalWeight === 100
                  ? 'bg-emerald-600'
                  : 'bg-[#1D4ED8]'
            }`}
            style={{ width: `${Math.min(summary.totalWeight, 100)}%` }}
          />
        </div>
      </div>

      {/* Evaluations Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Evaluaciones y calificaciones
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define primero los pesos porcentuales y luego ingresa la nota que obtuviste en cada una.
            </p>
          </div>
        </div>

        {loadingItems ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-10 bg-slate-100 rounded animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center border-b border-slate-100">
            <p className="text-sm font-medium text-slate-800">
              Aún no agregas cosas a calificar en este curso
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Usa el formulario de abajo para agregar tu primera evaluación, por ejemplo: Examen Uno (35%).
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Evaluación</th>
                  <th className="py-2.5 px-3 text-right">Peso (%)</th>
                  <th className="py-2.5 px-3 text-right">Tu nota</th>
                  <th className="py-2.5 px-3 text-right">Aporte</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3 text-right">Quitar</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <GradeRow
                    key={item.id}
                    item={item}
                    maxGrade={course.maxGrade}
                    onCommitDetails={onUpdateItemDetails}
                    onCommitScore={onUpdateItemScore}
                    onDraftChange={handleDraftChange}
                    onDelete={onDeleteItem}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Add New Evaluation Row */}
        <form
          onSubmit={handleAddSubmit}
          className="p-4 bg-slate-50/60 border-t border-slate-200"
        >
          {addError && (
            <div className="mb-3 p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {addError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label
                htmlFor="new-item-name"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Nueva evaluación
              </label>
              <input
                id="new-item-name"
                type="text"
                maxLength={BLUEPRINT_LIMITS.ITEM_NAME_MAX}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Examen Uno"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-item-weight"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Peso (%)
              </label>
              <div className="relative">
                <input
                  id="new-item-weight"
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  placeholder={String(Math.max(0, summary.remainingWeight))}
                  className="w-full pl-3 pr-7 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
                <span className="absolute right-2.5 top-2 text-xs font-mono text-slate-400">
                  %
                </span>
              </div>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="new-item-score"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Nota obtenida (opcional)
              </label>
              <input
                id="new-item-score"
                type="number"
                step="0.1"
                min="0"
                max={course.maxGrade}
                value={newScore}
                onChange={(e) => setNewScore(e.target.value)}
                placeholder="Dejar vacío si aún no rindes"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={adding}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {adding ? 'Agregando...' : 'Agregar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

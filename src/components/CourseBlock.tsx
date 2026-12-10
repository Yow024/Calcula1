import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  computeCourseSummary,
  type CourseData,
  type GradeItemData,
  type GroupMode,
} from '../lib/gradeMath';
import { BLUEPRINT_LIMITS, roundTo } from '../lib/validation';

interface CourseSummaryCardProps {
  course: CourseData;
  items: GradeItemData[];
  onOpen: () => void;
}

export function CourseSummaryCard({
  course,
  items,
  onOpen,
}: CourseSummaryCardProps) {
  const summary = useMemo(
    () =>
      computeCourseSummary(
        { maxGrade: 100, passingGrade: course.passingGrade },
        items,
        course.passingGrade
      ),
    [course.passingGrade, items]
  );

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left bg-white border border-slate-200 rounded-xl px-3.5 sm:px-4 py-2.5 sm:py-3 hover:border-slate-300 hover:bg-slate-50/40 active:bg-slate-50 transition-colors cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2.5 w-full pb-2">
        <h2 className="font-display text-base sm:text-xl font-semibold text-slate-900 truncate leading-tight min-w-0 flex-1">
          {course.name}
        </h2>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </div>

      <div className="w-full pt-2 border-t border-slate-100 grid grid-cols-3 items-center text-center">
        <div className="justify-self-start flex flex-col items-center">
          <div className="text-[10px] font-medium text-slate-400">
            Evaluaciones
          </div>
          <div className="font-mono text-xs sm:text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
            {summary.gradedCount}/{summary.totalCount}
          </div>
        </div>

        <div className="justify-self-center flex flex-col items-center">
          <div className="text-[10px] font-medium text-slate-400">Meta</div>
          <div className="font-mono text-xs sm:text-sm font-semibold text-slate-700 tabular-nums mt-0.5">
            {course.passingGrade.toFixed(0)}
          </div>
        </div>

        <div className="justify-self-end flex flex-col items-center">
          <div className="text-[10px] font-medium text-slate-400">Nota</div>
          <div className="font-mono text-xs sm:text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
            {summary.accumulatedScore.toFixed(2)}
            <span className="text-[11px] font-normal text-slate-400">/100</span>
          </div>
        </div>
      </div>
    </button>
  );
}

interface CourseDetailViewProps {
  course: CourseData;
  items: GradeItemData[];
  onBack: () => void;
  onUpdateCourseNameAndTarget: (
    courseId: string,
    name: string,
    targetGrade: number
  ) => Promise<void>;
  onDeleteCourse: (courseId: string) => Promise<void>;
  onCreateEvaluationGroup: (
    courseId: string,
    payload: {
      baseName: string;
      mode: GroupMode;
      weight: number;
      count: number;
    }
  ) => Promise<void>;
  onAddSiblingToGroup: (
    courseId: string,
    groupItems: GradeItemData[]
  ) => Promise<void>;
  onUpdateDynamicGroupWeight: (
    courseId: string,
    groupItems: GradeItemData[],
    newTotalWeight: number
  ) => Promise<void>;
  onUpdateItemDetails: (
    courseId: string,
    itemId: string,
    details: { name: string; weight: number; order: number }
  ) => Promise<void>;
  onUpdateItemScore: (
    courseId: string,
    itemId: string,
    score: number | null
  ) => Promise<void>;
  onDeleteItem: (
    courseId: string,
    itemId: string,
    remainingGroupSiblings?: GradeItemData[]
  ) => Promise<void>;
}

interface EvaluationCardProps {
  item: GradeItemData;
  isEditMode: boolean;
  isDynamicItem: boolean;
  neededForGoal: number | null;
  alreadyMetGoal: boolean;
  noPendingRemaining: boolean;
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

function EvaluationCard({
  item,
  isEditMode,
  isDynamicItem,
  neededForGoal,
  alreadyMetGoal,
  noPendingRemaining,
  onCommitDetails,
  onCommitScore,
  onDraftChange,
  onDelete,
}: EvaluationCardProps) {
  const [nameInput, setNameInput] = useState(item.name);
  const [editingName, setEditingName] = useState(false);
  const [weightInput, setWeightInput] = useState(String(item.weight));
  const [scoreInput, setScoreInput] = useState(
    item.score === null ? '' : String(item.score)
  );
  const [isScoreFocused, setIsScoreFocused] = useState(false);

  useEffect(() => {
    setNameInput(item.name);
  }, [item.name]);

  useEffect(() => {
    setWeightInput(String(item.weight));
  }, [item.weight]);

  useEffect(() => {
    setScoreInput(item.score === null ? '' : String(item.score));
  }, [item.score]);

  useEffect(() => {
    if (!isEditMode) {
      setEditingName(false);
    }
  }, [isEditMode]);

  const parsedWeight = useMemo(() => {
    const n = Number(weightInput);
    if (!Number.isFinite(n)) return item.weight;
    return Math.min(Math.max(n, 0), 100);
  }, [weightInput, item.weight]);

  const parsedScore = useMemo(() => {
    if (scoreInput.trim() === '') return null;
    const n = Number(scoreInput);
    if (!Number.isFinite(n)) return item.score;
    return Math.min(Math.max(n, 0), 100);
  }, [scoreInput, item.score]);

  const contribution =
    parsedScore !== null ? roundTo((parsedScore * parsedWeight) / 100, 2) : null;

  const commitNameOrWeight = async () => {
    const cleanName = nameInput.trim().slice(0, BLUEPRINT_LIMITS.ITEM_NAME_MAX);
    const nextName = cleanName || item.name;
    if (!cleanName) setNameInput(item.name);
    setEditingName(false);

    const rawW = Number(weightInput);
    const nextWeight = isDynamicItem
      ? item.weight
      : Number.isFinite(rawW)
        ? roundTo(Math.min(Math.max(rawW, 0), 100), 2)
        : item.weight;
    setWeightInput(String(nextWeight));

    if (nextName !== item.name || nextWeight !== item.weight) {
      await onCommitDetails(item.id, {
        name: nextName,
        weight: nextWeight,
        order: item.order,
      });
    }
    onDraftChange(item.id, null);
  };

  const commitScore = async () => {
    const trimmed = scoreInput.trim();
    let nextScore: number | null = null;
    if (trimmed !== '') {
      const raw = Number(trimmed);
      if (Number.isFinite(raw)) {
        nextScore = roundTo(Math.min(Math.max(raw, 0), 100), 2);
      } else {
        nextScore = item.score;
      }
    }
    setScoreInput(nextScore === null ? '' : String(nextScore));

    if (nextScore !== item.score) {
      await onCommitScore(item.id, nextScore);
    }
    onDraftChange(item.id, null);
  };

  const showNeededOverlay = scoreInput.trim() === '' && !isScoreFocused;

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 sm:px-3.5 py-2 hover:border-slate-300 transition-colors">
      {isEditMode ? (
        <div className="flex flex-col gap-2">
          {/* Edit Mode Row 1: Full-width Name + Delete button */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {editingName ? (
                <input
                  type="text"
                  autoFocus
                  value={nameInput}
                  maxLength={BLUEPRINT_LIMITS.ITEM_NAME_MAX}
                  aria-label={`Editar nombre de ${item.name}`}
                  onChange={(e) => setNameInput(e.target.value)}
                  onBlur={commitNameOrWeight}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') {
                      setNameInput(item.name);
                      setEditingName(false);
                    }
                  }}
                  className="w-full px-2 py-0.5 text-xs sm:text-sm font-semibold text-slate-900 bg-slate-50 border border-[#1D4ED8] rounded focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  title="Toca para editar el nombre"
                  className="group inline-flex items-center gap-1.5 text-left min-w-0 max-w-full"
                >
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                    {item.name}
                  </span>
                  <Pencil className="w-3 h-3 text-slate-400 group-hover:text-slate-600 transition-colors shrink-0" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label={`Eliminar ${item.name}`}
              className="p-1 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Edit Mode Row 2: Weight + Aporte on left, Score/Necesitas on right */}
          <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-slate-100">
            <div className="flex flex-col gap-0.5 min-w-0 text-xs text-slate-500 tabular-nums">
              {isDynamicItem ? (
                <span>
                  Peso:{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {item.weight}%
                  </span>
                </span>
              ) : (
                <label className="inline-flex items-center gap-1.5">
                  <span>Peso:</span>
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
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    className="w-14 px-1.5 py-0.5 text-xs font-mono font-semibold text-right text-slate-800 bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <span className="font-mono">%</span>
                </label>
              )}

              {contribution !== null && (
                <span className="font-mono text-[11px] font-medium text-slate-600">
                  Aporte: +{contribution.toFixed(2)} pts
                </span>
              )}
            </div>

            <div className="relative w-32 sm:w-36 shrink-0">
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={scoreInput}
                aria-label={`Nota obtenida en ${item.name}`}
                onFocus={() => setIsScoreFocused(true)}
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
                        score: Math.min(Math.max(n, 0), 100),
                      });
                    }
                  }
                }}
                onBlur={() => {
                  setIsScoreFocused(false);
                  void commitScore();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                className={`w-full px-2.5 py-1.5 text-xs sm:text-sm font-mono tabular-nums rounded-lg border focus:outline-none transition-colors ${
                  parsedScore !== null
                    ? 'bg-white border-slate-300 text-slate-900 font-semibold text-right pr-10 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/20'
                    : 'bg-slate-50 border-slate-200 text-slate-900 text-right focus:bg-white focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/20'
                }`}
              />

              {parsedScore !== null && !isScoreFocused && (
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                  /100
                </span>
              )}

              {showNeededOverlay && (
                <div className="absolute inset-0 px-2.5 flex items-center justify-between pointer-events-none">
                  <span className="text-[10px] sm:text-[11px] font-medium text-slate-500">
                    Necesitas
                  </span>
                  {alreadyMetGoal ? (
                    <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                      0.00
                    </span>
                  ) : noPendingRemaining || neededForGoal === null ? (
                    <span className="text-xs font-mono text-slate-400">—</span>
                  ) : (
                    <span
                      className={`text-xs sm:text-sm font-mono font-semibold tabular-nums ${
                        neededForGoal > 100 ? 'text-red-700' : 'text-[#1D4ED8]'
                      }`}
                    >
                      {neededForGoal.toFixed(1)}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* View Mode: Clean Name on left, Score/Needed box on right */
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <span className="block text-xs sm:text-sm font-semibold text-slate-900 truncate">
              {item.name}
            </span>
          </div>

          <div className="relative w-32 sm:w-36 shrink-0">
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={scoreInput}
              aria-label={`Nota obtenida en ${item.name}`}
              onFocus={() => setIsScoreFocused(true)}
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
                      score: Math.min(Math.max(n, 0), 100),
                    });
                  }
                }
              }}
              onBlur={() => {
                setIsScoreFocused(false);
                void commitScore();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              className={`w-full px-2.5 py-1.5 text-xs sm:text-sm font-mono tabular-nums rounded-lg border focus:outline-none transition-colors ${
                parsedScore !== null
                  ? 'bg-white border-slate-300 text-slate-900 font-semibold text-right pr-10 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/20'
                  : 'bg-slate-50 border-slate-200 text-slate-900 text-right focus:bg-white focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/20'
              }`}
            />

            {parsedScore !== null && !isScoreFocused && (
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                /100
              </span>
            )}

            {showNeededOverlay && (
              <div className="absolute inset-0 px-2.5 flex items-center justify-between pointer-events-none">
                <span className="text-[10px] sm:text-[11px] font-medium text-slate-500">
                  Necesitas
                </span>
                {alreadyMetGoal ? (
                  <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                    0.00
                  </span>
                ) : noPendingRemaining || neededForGoal === null ? (
                  <span className="text-xs font-mono text-slate-400">—</span>
                ) : (
                  <span
                    className={`text-xs sm:text-sm font-mono font-semibold tabular-nums ${
                      neededForGoal > 100 ? 'text-red-700' : 'text-[#1D4ED8]'
                    }`}
                  >
                    {neededForGoal.toFixed(1)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface EvaluationGroupSectionProps {
  groupId: string;
  groupItems: GradeItemData[];
  effectiveGroupItems: GradeItemData[];
  isEditMode: boolean;
  neededForGoal: number | null;
  alreadyMetGoal: boolean;
  noPendingRemaining: boolean;
  onAddSibling: () => Promise<void>;
  onUpdateGroupWeight: (newTotal: number) => Promise<void>;
  onCommitDetails: (
    itemId: string,
    details: { name: string; weight: number; order: number }
  ) => Promise<void>;
  onCommitScore: (itemId: string, score: number | null) => Promise<void>;
  onDraftChange: (
    itemId: string,
    draft: { weight: number; score: number | null } | null
  ) => void;
  onDeleteItem: (itemId: string) => Promise<void>;
}

function EvaluationGroupSection({
  groupItems,
  effectiveGroupItems,
  isEditMode,
  neededForGoal,
  alreadyMetGoal,
  noPendingRemaining,
  onAddSibling,
  onUpdateGroupWeight,
  onCommitDetails,
  onCommitScore,
  onDraftChange,
  onDeleteItem,
}: EvaluationGroupSectionProps) {
  const first = groupItems[0];
  const isDynamic = first.groupMode === 'dynamic';
  const groupName = first.groupName || first.name;
  const configuredWeight = first.groupWeight ?? first.weight;

  // Dynamic groups are collapsible by default so long lists stay compact
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [groupWeightInput, setGroupWeightInput] = useState(
    String(configuredWeight)
  );
  const [addingSibling, setAddingSibling] = useState(false);

  useEffect(() => {
    setGroupWeightInput(String(configuredWeight));
  }, [configuredWeight]);

  // Average across graded items inside this dynamic group
  const dynamicStats = useMemo(() => {
    const graded = effectiveGroupItems.filter((it) => it.score !== null);
    if (graded.length === 0) {
      return { average: null, gradedCount: 0, totalCount: effectiveGroupItems.length };
    }
    const sum = graded.reduce((acc, it) => acc + Number(it.score), 0);
    return {
      average: roundTo(sum / graded.length, 2),
      gradedCount: graded.length,
      totalCount: effectiveGroupItems.length,
    };
  }, [effectiveGroupItems]);

  const commitGroupWeight = async () => {
    const raw = Number(groupWeightInput);
    const next = Number.isFinite(raw)
      ? roundTo(Math.min(Math.max(raw, 0), 100), 2)
      : configuredWeight;
    setGroupWeightInput(String(next));
    if (next !== configuredWeight) {
      await onUpdateGroupWeight(next);
    }
  };

  const handleAddAnother = async () => {
    setAddingSibling(true);
    try {
      await onAddSibling();
      if (isDynamic) setIsGroupOpen(true);
    } finally {
      setAddingSibling(false);
    }
  };

  // Fixed group in clean View Mode: show plain rectangles directly without wrapper clutter
  if (!isDynamic && !isEditMode) {
    return (
      <div className="space-y-1.5">
        {groupItems.map((item) => (
          <EvaluationCard
            key={item.id}
            item={item}
            isEditMode={false}
            isDynamicItem={false}
            neededForGoal={neededForGoal}
            alreadyMetGoal={alreadyMetGoal}
            noPendingRemaining={noPendingRemaining}
            onCommitDetails={onCommitDetails}
            onCommitScore={onCommitScore}
            onDraftChange={onDraftChange}
            onDelete={onDeleteItem}
          />
        ))}
      </div>
    );
  }

  // Fixed group in Edit Mode: show Fijo: X% + tiny + circle button + editable cards
  if (!isDynamic && isEditMode) {
    return (
      <div className="bg-slate-100/70 border border-slate-200 rounded-xl p-2 sm:p-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0 flex-1 text-xs text-slate-600 tabular-nums">
            <span className="font-semibold text-slate-900 text-xs sm:text-sm truncate">
              {groupName}
            </span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="font-mono shrink-0">Fijo: {configuredWeight}%</span>
          </div>

          <button
            type="button"
            disabled={addingSibling}
            onClick={handleAddAnother}
            title={`Agregar otro (${configuredWeight}%)`}
            aria-label={`Agregar otro ${groupName} (${configuredWeight}%)`}
            className="w-6 h-6 inline-flex items-center justify-center text-[#1D4ED8] bg-white border border-slate-200 hover:border-[#1D4ED8] hover:bg-blue-50/50 rounded-full transition-colors shrink-0 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1.5">
          {groupItems.map((item) => (
            <EvaluationCard
              key={item.id}
              item={item}
              isEditMode={true}
              isDynamicItem={false}
              neededForGoal={neededForGoal}
              alreadyMetGoal={alreadyMetGoal}
              noPendingRemaining={noPendingRemaining}
              onCommitDetails={onCommitDetails}
              onCommitScore={onCommitScore}
              onDraftChange={onDraftChange}
              onDelete={onDeleteItem}
            />
          ))}
        </div>
      </div>
    );
  }

  // Dynamic group (Collapsible in both View Mode and Edit Mode)
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-3 sm:px-3.5 py-2 hover:bg-slate-50/60 transition-colors">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsGroupOpen((prev) => !prev)}
              aria-expanded={isGroupOpen}
              aria-label={isGroupOpen ? `Contraer ${groupName}` : `Desplegar ${groupName}`}
              className="p-0.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 shrink-0"
            >
              {isGroupOpen ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsGroupOpen((prev) => !prev)}
              className="text-left min-w-0 flex items-center gap-1.5 flex-1"
            >
              <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                {groupName}
              </span>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                {dynamicStats.gradedCount}/{dynamicStats.totalCount}
              </span>
            </button>
          </div>

          {/* Right: Dynamic Group Average (or Needed score if none graded) + Add button in Edit Mode */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsGroupOpen((prev) => !prev)}
              className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-right tabular-nums"
            >
              {dynamicStats.average !== null ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] sm:text-[11px] font-medium text-slate-500">
                    Promedio
                  </span>
                  <span className="font-mono text-xs sm:text-sm font-semibold text-slate-900">
                    {dynamicStats.average.toFixed(1)}
                    <span className="text-[11px] font-normal text-slate-400">/100</span>
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] sm:text-[11px] font-medium text-slate-500">
                    Necesitas
                  </span>
                  {alreadyMetGoal ? (
                    <span className="font-mono text-xs sm:text-sm font-semibold text-emerald-700">
                      0.00
                    </span>
                  ) : noPendingRemaining || neededForGoal === null ? (
                    <span className="font-mono text-xs sm:text-sm text-slate-400">—</span>
                  ) : (
                    <span
                      className={`font-mono text-xs sm:text-sm font-semibold ${
                        neededForGoal > 100 ? 'text-red-700' : 'text-[#1D4ED8]'
                      }`}
                    >
                      {neededForGoal.toFixed(1)}
                    </span>
                  )}
                </div>
              )}
            </button>

            {isEditMode && (
              <button
                type="button"
                disabled={addingSibling}
                onClick={handleAddAnother}
                title={`Agregar ${groupName}`}
                aria-label={`Agregar ${groupName}`}
                className="w-6 h-6 inline-flex items-center justify-center text-[#1D4ED8] bg-white border border-slate-200 hover:border-[#1D4ED8] hover:bg-blue-50/50 rounded-full transition-colors shrink-0 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {isEditMode && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-600 tabular-nums pl-1">
            <label className="inline-flex items-center gap-1.5">
              <span>Dinámico:</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={groupWeightInput}
                aria-label={`Peso total de ${groupName}`}
                onChange={(e) => setGroupWeightInput(e.target.value)}
                onBlur={commitGroupWeight}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                className="w-14 px-1.5 py-0.5 text-xs font-mono font-semibold text-right text-slate-900 bg-slate-50 border border-slate-300 rounded focus:bg-white focus:border-[#1D4ED8] focus:outline-none"
              />
              <span className="font-mono">%</span>
            </label>
            <span className="font-mono text-slate-500">
              {first.weight}% c/u
            </span>
          </div>
        )}
      </div>

      {isGroupOpen && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-2 space-y-1.5">
          {groupItems.map((item) => (
            <EvaluationCard
              key={item.id}
              item={item}
              isEditMode={isEditMode}
              isDynamicItem={true}
              neededForGoal={neededForGoal}
              alreadyMetGoal={alreadyMetGoal}
              noPendingRemaining={noPendingRemaining}
              onCommitDetails={onCommitDetails}
              onCommitScore={onCommitScore}
              onDraftChange={onDraftChange}
              onDelete={onDeleteItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function CourseDetailView({
  course,
  items,
  onBack,
  onUpdateCourseNameAndTarget,
  onDeleteCourse,
  onCreateEvaluationGroup,
  onAddSiblingToGroup,
  onUpdateDynamicGroupWeight,
  onUpdateItemDetails,
  onUpdateItemScore,
  onDeleteItem,
}: CourseDetailViewProps) {
  const [drafts, setDrafts] = useState<
    Record<string, { weight: number; score: number | null }>
  >({});
  const [targetInput, setTargetInput] = useState(String(course.passingGrade));
  const [courseNameInput, setCourseNameInput] = useState(course.name);
  const [editingCourseName, setEditingCourseName] = useState(false);

  // View Mode by default (shows only names and score/needed boxes until Editar is clicked)
  const [isEditMode, setIsEditMode] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<GroupMode>('fixed');
  const [newWeight, setNewWeight] = useState('');
  const [newCount, setNewCount] = useState('1');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const courseNameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTargetInput(String(course.passingGrade));
  }, [course.passingGrade]);

  useEffect(() => {
    setCourseNameInput(course.name);
  }, [course.name]);

  useEffect(() => {
    if (editingCourseName) {
      courseNameRef.current?.focus();
      courseNameRef.current?.select();
    }
  }, [editingCourseName]);

  const effectiveItems = useMemo(
    () =>
      items.map((item) => {
        const draft = drafts[item.id];
        if (!draft) return item;
        return { ...item, weight: draft.weight, score: draft.score };
      }),
    [items, drafts]
  );

  const liveTarget = useMemo(() => {
    const n = Number(targetInput);
    if (!Number.isFinite(n)) return course.passingGrade;
    return Math.min(Math.max(n, 0), 100);
  }, [targetInput, course.passingGrade]);

  const summary = useMemo(
    () =>
      computeCourseSummary(
        { maxGrade: 100, passingGrade: liveTarget },
        effectiveItems,
        liveTarget
      ),
    [effectiveItems, liveTarget]
  );

  const ungradedItemsWeight = useMemo(
    () =>
      roundTo(
        effectiveItems
          .filter((it) => it.score === null)
          .reduce(
            (acc, it) => acc + (Number.isFinite(it.weight) ? it.weight : 0),
            0
          ),
        2
      ),
    [effectiveItems]
  );

  const neededCalculation = useMemo(() => {
    const pointsMissing = roundTo(liveTarget - summary.accumulatedScore, 2);
    if (pointsMissing <= 0) {
      return {
        alreadyMet: true,
        neededScore: 0,
        noPending: false,
      };
    }

    const denominator =
      summary.totalWeight >= 100
        ? ungradedItemsWeight
        : Math.max(ungradedItemsWeight, roundTo(100 - summary.gradedWeight, 2));

    if (denominator <= 0) {
      return {
        alreadyMet: false,
        neededScore: null,
        noPending: true,
      };
    }

    return {
      alreadyMet: false,
      neededScore: roundTo((pointsMissing / denominator) * 100, 2),
      noPending: false,
    };
  }, [
    liveTarget,
    summary.accumulatedScore,
    summary.totalWeight,
    summary.gradedWeight,
    ungradedItemsWeight,
  ]);

  // Group items preserving order of first appearance
  const groupedSections = useMemo(() => {
    const groups: {
      key: string;
      items: GradeItemData[];
      effectiveItems: GradeItemData[];
    }[] = [];
    const indexMap = new Map<string, number>();

    items.forEach((item, idx) => {
      const eff = effectiveItems[idx] || item;
      const key = item.groupId || `single_${item.id}`;
      const existingIdx = indexMap.get(key);
      if (existingIdx === undefined) {
        indexMap.set(key, groups.length);
        groups.push({ key, items: [item], effectiveItems: [eff] });
      } else {
        groups[existingIdx].items.push(item);
        groups[existingIdx].effectiveItems.push(eff);
      }
    });

    return groups;
  }, [items, effectiveItems]);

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

  const commitTargetAndName = async () => {
    const cleanName =
      courseNameInput.trim().slice(0, BLUEPRINT_LIMITS.COURSE_NAME_MAX) ||
      course.name;
    setCourseNameInput(cleanName);
    setEditingCourseName(false);

    const rawT = Number(targetInput);
    const nextTarget = Number.isFinite(rawT)
      ? roundTo(Math.min(Math.max(rawT, 0), 100), 2)
      : course.passingGrade;
    setTargetInput(String(nextTarget));

    if (cleanName !== course.name || nextTarget !== course.passingGrade) {
      await onUpdateCourseNameAndTarget(course.id, cleanName, nextTarget);
    }
  };

  const handleAddEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);

    const cleanName = newName.trim();
    if (!cleanName) {
      setAddError('Escribe el nombre (ej. Quiz, Examen, Proyecto).');
      return;
    }

    const rawWeight =
      newWeight.trim() === ''
        ? Math.max(0, summary.remainingWeight)
        : Number(newWeight);
    if (!Number.isFinite(rawWeight) || rawWeight < 0 || rawWeight > 100) {
      setAddError('El peso debe estar entre 0% y 100%.');
      return;
    }

    const parsedCount = Math.trunc(Number(newCount || '1'));
    if (!Number.isFinite(parsedCount) || parsedCount < 1 || parsedCount > 30) {
      setAddError('La cantidad debe estar entre 1 y 30.');
      return;
    }

    setAdding(true);
    try {
      await onCreateEvaluationGroup(course.id, {
        baseName: cleanName,
        mode: newMode,
        weight: roundTo(rawWeight, 2),
        count: parsedCount,
      });
      setNewName('');
      setNewWeight('');
      setNewCount('1');
      setNewMode('fixed');
      setShowAddForm(false);
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'No se pudo agregar la evaluación.'
      );
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="h-dvh bg-[#F8FAFC] flex flex-col overflow-hidden">
      {/* Dedicated App Course Screen Header with Back Navigation */}
      <header className="shrink-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-12 sm:h-14 flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver a la lista de cursos"
            className="inline-flex items-center gap-1 px-2 py-1.5 -ml-1 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>

          <div className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />

          <div className="min-w-0 flex-1">
            {editingCourseName ? (
              <input
                ref={courseNameRef}
                type="text"
                maxLength={BLUEPRINT_LIMITS.COURSE_NAME_MAX}
                value={courseNameInput}
                aria-label="Editar nombre del curso"
                onChange={(e) => setCourseNameInput(e.target.value)}
                onBlur={commitTargetAndName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') {
                    setCourseNameInput(course.name);
                    setEditingCourseName(false);
                  }
                }}
                className="w-full max-w-md px-2 py-0.5 font-display text-base sm:text-xl font-semibold text-slate-900 bg-white border border-[#1D4ED8] rounded-md focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingCourseName(true)}
                title="Toca para editar el nombre del curso"
                className="group inline-flex items-center gap-1.5 text-left min-w-0 max-w-full"
              >
                <h1 className="font-display text-base sm:text-xl font-semibold text-slate-900 truncate leading-tight">
                  {course.name}
                </h1>
                <Pencil className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-colors shrink-0" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Fixed-Viewport Course Workspace */}
      <main className="flex-1 min-h-0 max-w-5xl w-full mx-auto px-3.5 sm:px-6 py-2.5 sm:py-4 flex flex-col gap-2.5 sm:gap-3">
        {/* Top Row: Narrow Desired Grade Box + Wide Accumulated Nota & Evaluated Box (Side-by-side even on mobile) */}
        <div className="grid grid-cols-12 gap-2 sm:gap-3 items-stretch shrink-0">
          <div className="col-span-4 sm:col-span-3 bg-white border border-slate-200 rounded-lg p-2.5 sm:p-3 flex flex-col justify-between">
            <label
              htmlFor={`target-grade-${course.id}`}
              className="block text-[10px] sm:text-xs font-medium text-slate-600 mb-1 truncate"
            >
              Nota deseada
            </label>
            <div className="relative flex items-center">
              <input
                id={`target-grade-${course.id}`}
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                onBlur={commitTargetAndName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                className="w-full pl-2 pr-8 py-1 text-sm sm:text-base font-mono font-semibold tabular-nums text-[#1D4ED8] bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
              <span className="absolute right-2 text-[10px] font-mono text-slate-400 pointer-events-none">
                /100
              </span>
            </div>
          </div>

          <div className="col-span-8 sm:col-span-9 bg-white border border-slate-200 rounded-lg p-2.5 sm:p-3 flex items-center justify-between gap-2 sm:gap-6">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-xs font-medium text-slate-500">
                Nota acumulada
              </div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tabular-nums leading-none">
                  {summary.accumulatedScore.toFixed(2)}
                </span>
                <span className="font-mono text-[11px] sm:text-xs text-slate-400 tabular-nums">
                  /100
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-6 text-xs tabular-nums shrink-0">
              <div className="text-center sm:text-left">
                <div className="text-[10px] sm:text-xs text-slate-500">
                  Evaluado
                </div>
                <div className="font-mono text-xs sm:text-base font-semibold text-slate-900 mt-0.5">
                  {summary.gradedWeight}%
                  <span className="hidden sm:inline text-xs font-normal text-slate-400">
                    {' '}
                    de 100%
                  </span>
                </div>
              </div>

              <div className="text-center sm:text-left">
                <div className="text-[10px] sm:text-xs text-slate-500">
                  Total
                </div>
                <div
                  className={`font-mono text-xs sm:text-base font-semibold mt-0.5 ${
                    summary.totalWeight === 100
                      ? 'text-emerald-700'
                      : summary.totalWeight > 100
                        ? 'text-red-700'
                        : 'text-slate-900'
                  }`}
                >
                  {summary.totalWeight}%
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Evaluations Toolbar: Eliminar curso beside Editar */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-medium text-slate-500">
            Evaluaciones
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-600 bg-white border border-slate-200 hover:border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                Eliminar curso
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-0.5">
                <span className="text-xs text-red-700 font-medium whitespace-nowrap">
                  ¿Eliminar?
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteCourse(course.id)}
                  className="px-2 py-0.5 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700"
                >
                  Sí
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-0.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  No
                </button>
              </div>
            )}

            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setIsEditMode((prev) => {
                    const next = !prev;
                    if (!next) setShowAddForm(false);
                    return next;
                  });
                }}
                aria-pressed={isEditMode}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  isEditMode
                    ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {isEditMode ? (
                  <>
                    <Check className="w-3 h-3" />
                    Listo
                  </>
                ) : (
                  <>
                    <Pencil className="w-3 h-3" />
                    Editar
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Evaluations Container (Contained within fixed viewport height) */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 sm:space-y-2 pr-0.5">
          {groupedSections.map((group) => (
            <EvaluationGroupSection
              key={group.key}
              groupId={group.key}
              groupItems={group.items}
              effectiveGroupItems={group.effectiveItems}
              isEditMode={isEditMode}
              neededForGoal={neededCalculation.neededScore}
              alreadyMetGoal={neededCalculation.alreadyMet}
              noPendingRemaining={neededCalculation.noPending}
              onAddSibling={() => onAddSiblingToGroup(course.id, group.items)}
              onUpdateGroupWeight={(newTotal) =>
                onUpdateDynamicGroupWeight(course.id, group.items, newTotal)
              }
              onCommitDetails={(itemId, details) =>
                onUpdateItemDetails(course.id, itemId, details)
              }
              onCommitScore={(itemId, score) =>
                onUpdateItemScore(course.id, itemId, score)
              }
              onDraftChange={handleDraftChange}
              onDeleteItem={(itemId) => {
                const remaining = group.items.filter((i) => i.id !== itemId);
                return onDeleteItem(course.id, itemId, remaining);
              }}
            />
          ))}
        </div>

        {/* Collapsible "Agregar evaluación" Trigger or Compact Form anchored cleanly */}
        {(isEditMode || items.length === 0) && (
          <div className="shrink-0">
            {!showAddForm ? (
              <button
                type="button"
                onClick={() => {
                  setAddError(null);
                  setShowAddForm(true);
                }}
                className="w-full py-2.5 px-4 bg-white border border-dashed border-slate-300 hover:border-[#1D4ED8] hover:bg-blue-50/30 rounded-lg flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-[#1D4ED8] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Agregar evaluación
              </button>
            ) : (
              <form
                onSubmit={handleAddEvaluation}
                className="bg-white border border-slate-300 rounded-lg p-3 space-y-2.5"
              >
                {addError && (
                  <div className="p-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                    {addError}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    Tipo de peso
                  </span>
                  <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setNewMode('fixed');
                        setNewCount('1');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        newMode === 'fixed'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Fijo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewMode('dynamic');
                        setNewCount('1');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        newMode === 'dynamic'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Dinámico
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                  <div className="col-span-2 sm:col-span-6">
                    <label
                      htmlFor={`new-item-name-${course.id}`}
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Nombre de la evaluación
                    </label>
                    <input
                      id={`new-item-name-${course.id}`}
                      type="text"
                      autoFocus
                      maxLength={BLUEPRINT_LIMITS.ITEM_NAME_MAX}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={
                        newMode === 'dynamic'
                          ? 'Ej. Quiz, Tarea...'
                          : 'Ej. Examen, Proyecto...'
                      }
                      className="w-full px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-3">
                    <label
                      htmlFor={`new-item-weight-${course.id}`}
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      {newMode === 'dynamic' ? 'Peso total (%)' : 'Peso c/u (%)'}
                    </label>
                    <div className="relative">
                      <input
                        id={`new-item-weight-${course.id}`}
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={newWeight}
                        onChange={(e) => setNewWeight(e.target.value)}
                        placeholder={String(Math.max(0, summary.remainingWeight))}
                        className="w-full pl-2.5 pr-6 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                        %
                      </span>
                    </div>
                  </div>

                  <div className="col-span-1 sm:col-span-3">
                    <label
                      htmlFor={`new-item-count-${course.id}`}
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Cantidad
                    </label>
                    <input
                      id={`new-item-count-${course.id}`}
                      type="number"
                      min="1"
                      max="30"
                      value={newCount}
                      onChange={(e) => setNewCount(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddForm(false);
                      setAddError(null);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={adding}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {adding ? 'Agregando...' : 'Agregar evaluación'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

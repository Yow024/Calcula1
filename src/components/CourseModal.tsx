import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CourseData } from '../lib/gradeMath';
import {
  BLUEPRINT_LIMITS,
  COURSE_TEMPLATES,
  GRADE_SCALE_PRESETS,
  type ItemTemplate,
} from '../lib/validation';

interface CourseModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialCourse?: CourseData | null;
  defaultMaxGrade: number;
  defaultPassingGrade: number;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    code: string;
    term: string;
    maxGrade: number;
    passingGrade: number;
    credits: number;
    templateItems?: ItemTemplate[];
  }) => Promise<void>;
}

export function CourseModal({
  isOpen,
  mode,
  initialCourse,
  defaultMaxGrade,
  defaultPassingGrade,
  onClose,
  onSubmit,
}: CourseModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [term, setTerm] = useState('');
  const [maxGrade, setMaxGrade] = useState(String(defaultMaxGrade));
  const [passingGrade, setPassingGrade] = useState(String(defaultPassingGrade));
  const [credits, setCredits] = useState('4');
  const [templateId, setTemplateId] = useState('blank');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (mode === 'edit' && initialCourse) {
      setName(initialCourse.name);
      setCode(initialCourse.code);
      setTerm(initialCourse.term);
      setMaxGrade(String(initialCourse.maxGrade));
      setPassingGrade(String(initialCourse.passingGrade));
      setCredits(String(initialCourse.credits));
    } else {
      setName('');
      setCode('');
      setTerm('');
      setMaxGrade(String(defaultMaxGrade));
      setPassingGrade(String(defaultPassingGrade));
      setCredits('4');
      setTemplateId('blank');
    }
  }, [isOpen, mode, initialCourse, defaultMaxGrade, defaultPassingGrade]);

  if (!isOpen) return null;

  const handlePresetClick = (presetMax: number, presetPass: number) => {
    setMaxGrade(String(presetMax));
    setPassingGrade(String(presetPass));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Escribe el nombre del curso.');
      return;
    }

    const parsedMax = Number(maxGrade);
    const parsedPass = Number(passingGrade);
    const parsedCredits = Number(credits || '0');

    if (!Number.isFinite(parsedMax) || parsedMax <= 0 || parsedMax > 1000) {
      setErrorMsg('La nota máxima debe ser mayor a 0 y menor o igual a 1000.');
      return;
    }
    if (!Number.isFinite(parsedPass) || parsedPass < 0 || parsedPass > parsedMax) {
      setErrorMsg('La nota mínima aprobatoria debe estar entre 0 y la nota máxima.');
      return;
    }
    if (!Number.isFinite(parsedCredits) || parsedCredits < 0 || parsedCredits > 50) {
      setErrorMsg('Los créditos deben estar entre 0 y 50.');
      return;
    }

    const selectedTemplate = COURSE_TEMPLATES.find((t) => t.id === templateId);

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        code: code.trim(),
        term: term.trim(),
        maxGrade: parsedMax,
        passingGrade: parsedPass,
        credits: parsedCredits,
        templateItems: mode === 'create' ? selectedTemplate?.items : undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar el curso.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="course-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2
            id="course-modal-title"
            className="font-display text-xl font-semibold text-slate-900"
          >
            {mode === 'create' ? 'Crear nuevo curso' : 'Editar curso'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div>
            <label
              htmlFor="course-name"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Nombre del curso
            </label>
            <input
              id="course-name"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.COURSE_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Cálculo Diferencial"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="course-code"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Código (opcional)
              </label>
              <input
                id="course-code"
                type="text"
                maxLength={BLUEPRINT_LIMITS.COURSE_CODE_MAX}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ej. MAT-101"
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="course-term"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Ciclo / Periodo
              </label>
              <input
                id="course-term"
                type="text"
                maxLength={BLUEPRINT_LIMITS.COURSE_TERM_MAX}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Ej. 2026-II"
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="course-credits"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Créditos
              </label>
              <input
                id="course-credits"
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-sm font-medium text-slate-700">
                Escala de calificación
              </span>
              <div className="flex flex-wrap gap-1.5">
                {GRADE_SCALE_PRESETS.map((preset) => {
                  const active =
                    Number(maxGrade) === preset.maxGrade &&
                    Number(passingGrade) === preset.passingGrade;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        handlePresetClick(preset.maxGrade, preset.passingGrade)
                      }
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="course-max-grade"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Nota máxima
                </label>
                <input
                  id="course-max-grade"
                  type="number"
                  step="0.1"
                  min="1"
                  max="1000"
                  required
                  value={maxGrade}
                  onChange={(e) => setMaxGrade(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>

              <div>
                <label
                  htmlFor="course-passing-grade"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Nota mínima para aprobar
                </label>
                <input
                  id="course-passing-grade"
                  type="number"
                  step="0.1"
                  min="0"
                  max={maxGrade || 1000}
                  required
                  value={passingGrade}
                  onChange={(e) => setPassingGrade(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
            </div>
          </div>

          {mode === 'create' && (
            <div className="pt-2 border-t border-slate-100">
              <span className="block text-sm font-medium text-slate-700 mb-2">
                Estructura inicial de evaluaciones
              </span>
              <div className="grid grid-cols-1 gap-2">
                {COURSE_TEMPLATES.map((tpl) => (
                  <label
                    key={tpl.id}
                    className={`flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                      templateId === tpl.id
                        ? 'border-[#1D4ED8] bg-blue-50/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="course-template"
                      value={tpl.id}
                      checked={templateId === tpl.id}
                      onChange={() => setTemplateId(tpl.id)}
                      className="mt-0.5 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                    />
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {tpl.label}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {tpl.description}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting
                ? 'Guardando...'
                : mode === 'create'
                  ? 'Crear curso'
                  : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

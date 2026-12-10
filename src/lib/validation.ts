// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX_LENGTH: 128,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 200,
  PHOTO_URL_MAX: 500,
  COURSE_NAME_MIN: 1,
  COURSE_NAME_MAX: 120,
  COURSE_CODE_MAX: 30,
  COURSE_TERM_MAX: 50,
  ITEM_NAME_MIN: 1,
  ITEM_NAME_MAX: 120,
  MAX_GRADE_UPPER_BOUND: 1000,
  MAX_CREDITS: 50,
  MAX_WEIGHT: 100,
  MAX_ORDER: 10000,
} as const;

export interface ScalePreset {
  id: string;
  label: string;
  maxGrade: number;
  passingGrade: number;
  hint: string;
}

export const GRADE_SCALE_PRESETS: ScalePreset[] = [
  {
    id: '0-20',
    label: 'Escala 0 – 20',
    maxGrade: 20,
    passingGrade: 11,
    hint: 'Aprobatoria 11.0',
  },
  {
    id: '0-10',
    label: 'Escala 0 – 10',
    maxGrade: 10,
    passingGrade: 6,
    hint: 'Aprobatoria 6.0',
  },
  {
    id: '0-100',
    label: 'Escala 0 – 100',
    maxGrade: 100,
    passingGrade: 60,
    hint: 'Aprobatoria 60.0',
  },
  {
    id: '0-5',
    label: 'Escala 0 – 5',
    maxGrade: 5,
    passingGrade: 3,
    hint: 'Aprobatoria 3.0',
  },
  {
    id: '1-7',
    label: 'Escala 1 – 7',
    maxGrade: 7,
    passingGrade: 4,
    hint: 'Aprobatoria 4.0',
  },
];

export interface ItemTemplate {
  name: string;
  weight: number;
}

export const COURSE_TEMPLATES: {
  id: string;
  label: string;
  description: string;
  items: ItemTemplate[];
}[] = [
  {
    id: 'blank',
    label: 'Curso vacío',
    description: 'Agrega tus propias evaluaciones y porcentajes desde cero.',
    items: [],
  },
  {
    id: 'classic',
    label: 'Parciales y Prácticas',
    description: 'Examen Uno (30%), Examen Final (40%), Prácticas (30%).',
    items: [
      { name: 'Examen Uno', weight: 30 },
      { name: 'Examen Final', weight: 40 },
      { name: 'Prácticas y Trabajos', weight: 30 },
    ],
  },
  {
    id: 'continuous',
    label: 'Evaluación Continua',
    description: 'Examen Uno (35%), Examen Dos (35%), Talleres (20%), Participación (10%).',
    items: [
      { name: 'Examen Uno', weight: 35 },
      { name: 'Examen Dos', weight: 35 },
      { name: 'Talleres', weight: 20 },
      { name: 'Participación', weight: 10 },
    ],
  },
];

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function generateSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  const raw = `${prefix}_${Date.now().toString(36)}_${rand}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, BLUEPRINT_LIMITS.ID_MAX_LENGTH);
}

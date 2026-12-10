import { roundTo } from './validation';

export type GroupMode = 'dynamic' | 'fixed';

export interface GradeItemData {
  id: string;
  courseId: string;
  ownerId: string;
  name: string;
  weight: number;
  score: number | null;
  order: number;
  groupId?: string;
  groupName?: string;
  groupMode?: GroupMode;
  groupWeight?: number;
}

export interface CourseData {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  term: string;
  maxGrade: number;
  passingGrade: number;
  credits: number;
  createdAtMs?: number;
}

export type CourseStatus =
  | 'empty'
  | 'passing'
  | 'on_track'
  | 'at_risk'
  | 'failed';

export interface CourseSummary {
  totalWeight: number;
  remainingWeight: number;
  gradedWeight: number;
  ungradedWeight: number;
  accumulatedScore: number;
  currentAverage: number | null;
  projectedFinalIfZero: number;
  projectedFinalIfMax: number;
  neededForPassing: number | null;
  alreadyPassed: boolean;
  impossibleToPass: boolean;
  status: CourseStatus;
  gradedCount: number;
  totalCount: number;
}

export function computeCourseSummary(
  course: Pick<CourseData, 'maxGrade' | 'passingGrade'>,
  items: Pick<GradeItemData, 'weight' | 'score'>[],
  targetOverride?: number
): CourseSummary {
  const totalWeight = roundTo(
    items.reduce((acc, item) => acc + (Number.isFinite(item.weight) ? item.weight : 0), 0),
    2
  );
  const remainingWeight = roundTo(Math.max(0, 100 - totalWeight), 2);

  let gradedWeight = 0;
  let accumulatedScore = 0;
  let gradedCount = 0;

  for (const item of items) {
    const w = Number.isFinite(item.weight) ? item.weight : 0;
    if (item.score !== null && Number.isFinite(item.score)) {
      gradedWeight += w;
      accumulatedScore += (item.score * w) / 100;
      gradedCount += 1;
    }
  }

  gradedWeight = roundTo(gradedWeight, 2);
  accumulatedScore = roundTo(accumulatedScore, 2);

  // Ungraded weight uses remaining assigned weight up to 100% (or totalWeight - gradedWeight if > 100)
  const effectiveTotalWeight = Math.max(100, totalWeight);
  const ungradedAssignedWeight = roundTo(Math.max(0, totalWeight - gradedWeight), 2);
  const ungradedTo100 = roundTo(Math.max(0, effectiveTotalWeight - gradedWeight), 2);

  const currentAverage =
    gradedWeight > 0 ? roundTo((accumulatedScore / gradedWeight) * 100, 2) : null;

  const target =
    targetOverride !== undefined && Number.isFinite(targetOverride)
      ? targetOverride
      : course.passingGrade;

  const projectedFinalIfZero = accumulatedScore;
  const projectedFinalIfMax = roundTo(
    accumulatedScore + (course.maxGrade * ungradedTo100) / 100,
    2
  );

  const alreadyPassed = accumulatedScore >= target && items.length > 0;
  let neededForPassing: number | null = null;
  let impossibleToPass = false;

  if (ungradedTo100 > 0) {
    const rawNeeded = ((target - accumulatedScore) / ungradedTo100) * 100;
    neededForPassing = roundTo(Math.max(0, rawNeeded), 2);
    impossibleToPass = rawNeeded > course.maxGrade;
  } else if (gradedCount > 0) {
    neededForPassing = accumulatedScore >= target ? 0 : null;
    impossibleToPass = accumulatedScore < target;
  }

  let status: CourseStatus = 'empty';
  if (items.length === 0 || gradedCount === 0) {
    status = 'empty';
  } else if (ungradedAssignedWeight === 0 && remainingWeight === 0) {
    status = accumulatedScore >= course.passingGrade ? 'passing' : 'failed';
  } else if (accumulatedScore >= course.passingGrade) {
    status = 'passing';
  } else if (impossibleToPass) {
    status = 'at_risk';
  } else if (currentAverage !== null && currentAverage >= course.passingGrade) {
    status = 'on_track';
  } else {
    status = 'at_risk';
  }

  return {
    totalWeight,
    remainingWeight,
    gradedWeight,
    ungradedWeight: ungradedTo100,
    accumulatedScore,
    currentAverage,
    projectedFinalIfZero,
    projectedFinalIfMax,
    neededForPassing,
    alreadyPassed,
    impossibleToPass,
    status,
    gradedCount,
    totalCount: items.length,
  };
}

export function computeNeededForCustomTarget(
  summary: CourseSummary,
  targetGrade: number,
  maxGrade: number
): { needed: number | null; achievable: boolean; alreadyMet: boolean } {
  if (summary.accumulatedScore >= targetGrade) {
    return { needed: 0, achievable: true, alreadyMet: true };
  }
  if (summary.ungradedWeight <= 0) {
    return { needed: null, achievable: false, alreadyMet: false };
  }
  const needed = roundTo(
    ((targetGrade - summary.accumulatedScore) / summary.ungradedWeight) * 100,
    2
  );
  return {
    needed: Math.max(0, needed),
    achievable: needed <= maxGrade,
    alreadyMet: false,
  };
}

export function computeOverallAverage(
  courses: CourseData[],
  itemsByCourse: Record<string, GradeItemData[]>
): {
  normalizedPercentage: number | null;
  totalCredits: number;
  gradedCoursesCount: number;
} {
  let weightedSum = 0;
  let weightDenominator = 0;
  let totalCredits = 0;
  let gradedCoursesCount = 0;

  for (const course of courses) {
    totalCredits += course.credits || 0;
    const items = itemsByCourse[course.id] || [];
    const summary = computeCourseSummary(course, items);
    if (summary.currentAverage !== null && course.maxGrade > 0) {
      gradedCoursesCount += 1;
      const pct = (summary.currentAverage / course.maxGrade) * 100;
      const factor = course.credits > 0 ? course.credits : 1;
      weightedSum += pct * factor;
      weightDenominator += factor;
    }
  }

  return {
    normalizedPercentage:
      weightDenominator > 0 ? roundTo(weightedSum / weightDenominator, 1) : null,
    totalCredits: roundTo(totalCredits, 1),
    gradedCoursesCount,
  };
}

export function distributeDynamicWeights(
  totalWeight: number,
  count: number
): number[] {
  if (count <= 0) return [];
  const safeTotal = Math.min(Math.max(totalWeight, 0), 100);
  const totalHundredths = Math.round(safeTotal * 100);
  const baseHundredths = Math.floor(totalHundredths / count);
  const remainder = totalHundredths - baseHundredths * count;

  return Array.from({ length: count }, (_, idx) => {
    const hundredths = idx < remainder ? baseHundredths + 1 : baseHundredths;
    return hundredths / 100;
  });
}

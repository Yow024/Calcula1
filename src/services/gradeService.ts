import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import {
  distributeDynamicWeights,
  type CourseData,
  type GradeItemData,
  type GroupMode,
} from '../lib/gradeMath';
import {
  BLUEPRINT_LIMITS,
  clampNumber,
  generateSafeDocId,
  sanitizeString,
  type ItemTemplate,
} from '../lib/validation';

export function subscribeCourses(
  ownerId: string,
  onData: (courses: CourseData[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = 'courses';
  const q = query(collection(db, 'courses'), where('ownerId', '==', ownerId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: CourseData[] = snapshot.docs.map((d) => {
        const data = d.data();
        const createdAtVal = data.createdAt;
        const createdAtMs =
          createdAtVal && typeof createdAtVal.toMillis === 'function'
            ? createdAtVal.toMillis()
            : Date.now();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          name: String(data.name ?? ''),
          code: String(data.code ?? ''),
          term: String(data.term ?? ''),
          maxGrade: Number(data.maxGrade ?? 100),
          passingGrade: Number(data.passingGrade ?? 70),
          credits: Number(data.credits ?? 0),
          createdAtMs,
        };
      });
      list.sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
      onData(list);
    },
    (error) => {
      if ((error as { code?: string })?.code === 'unavailable') {
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
}

export function subscribeCourseItems(
  courseId: string,
  ownerId: string,
  onData: (items: GradeItemData[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = `courses/${courseId}/items`;
  const q = query(
    collection(db, 'courses', courseId, 'items'),
    where('ownerId', '==', ownerId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: GradeItemData[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          courseId: String(data.courseId ?? courseId),
          ownerId: String(data.ownerId ?? ownerId),
          name: String(data.name ?? ''),
          weight: Number(data.weight ?? 0),
          score:
            data.score === null || data.score === undefined
              ? null
              : Number(data.score),
          order: Number(data.order ?? 0),
          groupId: data.groupId ? String(data.groupId) : undefined,
          groupName: data.groupName ? String(data.groupName) : undefined,
          groupMode:
            data.groupMode === 'dynamic' || data.groupMode === 'fixed'
              ? data.groupMode
              : undefined,
          groupWeight:
            data.groupWeight !== undefined ? Number(data.groupWeight) : undefined,
        };
      });
      list.sort((a, b) => a.order - b.order);
      onData(list);
    },
    (error) => {
      if ((error as { code?: string })?.code === 'unavailable') {
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
}

export interface CreateCourseInput {
  courseId?: string;
  ownerId: string;
  name: string;
  code: string;
  term: string;
  maxGrade: number;
  passingGrade: number;
  credits: number;
  templateItems?: ItemTemplate[];
}

export async function createCourse(input: CreateCourseInput): Promise<string> {
  const courseId = input.courseId || generateSafeDocId('crs');
  const path = `courses/${courseId}`;
  const cleanName = sanitizeString(input.name, BLUEPRINT_LIMITS.COURSE_NAME_MAX);
  if (!cleanName) {
    throw new Error('El nombre del curso es obligatorio.');
  }
  const cleanCode = sanitizeString(input.code, BLUEPRINT_LIMITS.COURSE_CODE_MAX);
  const cleanTerm = sanitizeString(input.term, BLUEPRINT_LIMITS.COURSE_TERM_MAX);
  const maxGrade = clampNumber(
    input.maxGrade,
    1,
    BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND
  );
  const passingGrade = clampNumber(input.passingGrade, 0, maxGrade);
  const credits = clampNumber(input.credits, 0, BLUEPRINT_LIMITS.MAX_CREDITS);

  try {
    await setDoc(doc(db, 'courses', courseId), {
      ownerId: input.ownerId,
      name: cleanName,
      code: cleanCode,
      term: cleanTerm,
      maxGrade,
      passingGrade,
      credits,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.templateItems && input.templateItems.length > 0) {
      const batch = writeBatch(db);
      input.templateItems.forEach((item, index) => {
        const itemId = generateSafeDocId('itm');
        const groupId = generateSafeDocId('grp');
        const itemName = sanitizeString(item.name, BLUEPRINT_LIMITS.ITEM_NAME_MAX);
        const weight = clampNumber(item.weight, 0, BLUEPRINT_LIMITS.MAX_WEIGHT);
        const itemRef = doc(db, 'courses', courseId, 'items', itemId);
        batch.set(itemRef, {
          courseId,
          ownerId: input.ownerId,
          name: itemName,
          weight,
          score: null,
          order: index,
          groupId,
          groupName: itemName,
          groupMode: 'fixed',
          groupWeight: weight,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    return courseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourse(
  courseId: string,
  input: Omit<CreateCourseInput, 'ownerId' | 'templateItems'>
): Promise<void> {
  const path = `courses/${courseId}`;
  const cleanName = sanitizeString(input.name, BLUEPRINT_LIMITS.COURSE_NAME_MAX);
  if (!cleanName) {
    throw new Error('El nombre del curso es obligatorio.');
  }
  const maxGrade = clampNumber(
    input.maxGrade,
    1,
    BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND
  );
  const passingGrade = clampNumber(input.passingGrade, 0, maxGrade);
  const credits = clampNumber(input.credits, 0, BLUEPRINT_LIMITS.MAX_CREDITS);

  try {
    await updateDoc(doc(db, 'courses', courseId), {
      name: cleanName,
      code: sanitizeString(input.code, BLUEPRINT_LIMITS.COURSE_CODE_MAX),
      term: sanitizeString(input.term, BLUEPRINT_LIMITS.COURSE_TERM_MAX),
      maxGrade,
      passingGrade,
      credits,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCourse(
  courseId: string,
  ownerId: string,
  knownItemIds?: string[]
): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    if (knownItemIds && knownItemIds.length > 0) {
      const batch = writeBatch(db);
      knownItemIds.forEach((id) =>
        batch.delete(doc(db, 'courses', courseId, 'items', id))
      );
      batch.delete(doc(db, 'courses', courseId));
      await batch.commit();
      return;
    }

    const itemsQuery = query(
      collection(db, 'courses', courseId, 'items'),
      where('ownerId', '==', ownerId)
    );
    const itemsSnap = await getDocs(itemsQuery);
    if (!itemsSnap.empty) {
      const batch = writeBatch(db);
      itemsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'courses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addGradeItem(input: {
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
}): Promise<string> {
  const itemId = generateSafeDocId('itm');
  const path = `courses/${input.courseId}/items/${itemId}`;
  const cleanName = sanitizeString(input.name, BLUEPRINT_LIMITS.ITEM_NAME_MAX);
  if (!cleanName) {
    throw new Error('El nombre de la evaluación es obligatorio.');
  }
  const weight = clampNumber(input.weight, 0, BLUEPRINT_LIMITS.MAX_WEIGHT);
  const score =
    input.score === null
      ? null
      : clampNumber(input.score, 0, BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND);
  const order = Math.trunc(clampNumber(input.order, 0, BLUEPRINT_LIMITS.MAX_ORDER));
  const groupId = input.groupId || generateSafeDocId('grp');
  const groupName = sanitizeString(
    input.groupName || cleanName,
    BLUEPRINT_LIMITS.ITEM_NAME_MAX
  );
  const groupMode: GroupMode = input.groupMode || 'fixed';
  const groupWeight = clampNumber(
    input.groupWeight ?? weight,
    0,
    BLUEPRINT_LIMITS.MAX_WEIGHT
  );

  try {
    await setDoc(doc(db, 'courses', input.courseId, 'items', itemId), {
      courseId: input.courseId,
      ownerId: input.ownerId,
      name: cleanName,
      weight,
      score,
      order,
      groupId,
      groupName,
      groupMode,
      groupWeight,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return itemId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createEvaluationGroup(input: {
  courseId: string;
  ownerId: string;
  baseName: string;
  mode: GroupMode;
  weight: number;
  count: number;
  startingOrder: number;
  groupId?: string;
  itemIds?: string[];
}): Promise<void> {
  const cleanBase = sanitizeString(
    input.baseName,
    BLUEPRINT_LIMITS.ITEM_NAME_MAX
  );
  if (!cleanBase) {
    throw new Error('El nombre de la evaluación es obligatorio.');
  }
  const safeCount = Math.trunc(clampNumber(input.count, 1, 30));
  const safeWeight = clampNumber(input.weight, 0, BLUEPRINT_LIMITS.MAX_WEIGHT);
  const groupId = input.groupId || generateSafeDocId('grp');
  const path = `courses/${input.courseId}/items`;

  const weights =
    input.mode === 'dynamic'
      ? distributeDynamicWeights(safeWeight, safeCount)
      : Array.from({ length: safeCount }, () => safeWeight);

  try {
    const batch = writeBatch(db);
    for (let i = 0; i < safeCount; i += 1) {
      const itemId = input.itemIds?.[i] || generateSafeDocId('itm');
      const itemName =
        safeCount === 1 && input.mode === 'fixed'
          ? cleanBase
          : sanitizeString(`${cleanBase} ${i + 1}`, BLUEPRINT_LIMITS.ITEM_NAME_MAX);
      batch.set(doc(db, 'courses', input.courseId, 'items', itemId), {
        courseId: input.courseId,
        ownerId: input.ownerId,
        name: itemName,
        weight: weights[i],
        score: null,
        order: Math.trunc(
          clampNumber(input.startingOrder + i, 0, BLUEPRINT_LIMITS.MAX_ORDER)
        ),
        groupId,
        groupName: cleanBase,
        groupMode: input.mode,
        groupWeight: safeWeight,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addSiblingToGroup(input: {
  courseId: string;
  ownerId: string;
  groupItems: GradeItemData[];
  nextOrder: number;
  itemId?: string;
}): Promise<void> {
  if (input.groupItems.length === 0) return;
  const first = input.groupItems[0];
  const groupId = first.groupId || generateSafeDocId('grp');
  const baseName = first.groupName || first.name.replace(/\s+\d+$/, '');
  const mode: GroupMode = first.groupMode || 'fixed';
  const groupWeight = first.groupWeight ?? first.weight;
  const nextNumber = input.groupItems.length + 1;
  const newItemName = sanitizeString(
    `${baseName} ${nextNumber}`,
    BLUEPRINT_LIMITS.ITEM_NAME_MAX
  );
  const newItemId = input.itemId || generateSafeDocId('itm');
  const path = `courses/${input.courseId}/items`;

  try {
    const batch = writeBatch(db);
    if (mode === 'dynamic') {
      const weights = distributeDynamicWeights(
        groupWeight,
        input.groupItems.length + 1
      );
      input.groupItems.forEach((existingItem, idx) => {
        batch.update(doc(db, 'courses', input.courseId, 'items', existingItem.id), {
          weight: weights[idx],
          groupWeight,
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, 'courses', input.courseId, 'items', newItemId), {
        courseId: input.courseId,
        ownerId: input.ownerId,
        name: newItemName,
        weight: weights[input.groupItems.length],
        score: null,
        order: Math.trunc(clampNumber(input.nextOrder, 0, BLUEPRINT_LIMITS.MAX_ORDER)),
        groupId,
        groupName: baseName,
        groupMode: 'dynamic',
        groupWeight,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'courses', input.courseId, 'items', newItemId), {
        courseId: input.courseId,
        ownerId: input.ownerId,
        name: newItemName,
        weight: clampNumber(groupWeight, 0, BLUEPRINT_LIMITS.MAX_WEIGHT),
        score: null,
        order: Math.trunc(clampNumber(input.nextOrder, 0, BLUEPRINT_LIMITS.MAX_ORDER)),
        groupId,
        groupName: baseName,
        groupMode: 'fixed',
        groupWeight: clampNumber(groupWeight, 0, BLUEPRINT_LIMITS.MAX_WEIGHT),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateDynamicGroupWeight(
  courseId: string,
  groupItems: GradeItemData[],
  newTotalWeight: number
): Promise<void> {
  if (groupItems.length === 0) return;
  const safeTotal = clampNumber(newTotalWeight, 0, BLUEPRINT_LIMITS.MAX_WEIGHT);
  const weights = distributeDynamicWeights(safeTotal, groupItems.length);
  const path = `courses/${courseId}/items`;

  try {
    const batch = writeBatch(db);
    groupItems.forEach((item, idx) => {
      batch.update(doc(db, 'courses', courseId, 'items', item.id), {
        weight: weights[idx],
        groupWeight: safeTotal,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateGradeItemScore(
  courseId: string,
  itemId: string,
  score: number | null
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}`;
  const cleanScore =
    score === null
      ? null
      : clampNumber(score, 0, BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND);
  try {
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId), {
      score: cleanScore,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateGradeItemDetails(
  courseId: string,
  itemId: string,
  details: { name: string; weight: number; order: number }
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}`;
  const cleanName = sanitizeString(details.name, BLUEPRINT_LIMITS.ITEM_NAME_MAX);
  if (!cleanName) {
    throw new Error('El nombre de la evaluación es obligatorio.');
  }
  try {
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId), {
      name: cleanName,
      weight: clampNumber(details.weight, 0, BLUEPRINT_LIMITS.MAX_WEIGHT),
      order: Math.trunc(clampNumber(details.order, 0, BLUEPRINT_LIMITS.MAX_ORDER)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGradeItem(
  courseId: string,
  itemId: string,
  groupSiblingsAfterDelete?: GradeItemData[]
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}`;
  try {
    const targetItem = groupSiblingsAfterDelete;
    if (targetItem && targetItem.length > 0 && targetItem[0].groupMode === 'dynamic') {
      const groupTotal = targetItem[0].groupWeight ?? 0;
      const weights = distributeDynamicWeights(groupTotal, targetItem.length);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'courses', courseId, 'items', itemId));
      targetItem.forEach((sib, idx) => {
        batch.update(doc(db, 'courses', courseId, 'items', sib.id), {
          weight: weights[idx],
          groupWeight: groupTotal,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } else {
      await deleteDoc(doc(db, 'courses', courseId, 'items', itemId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

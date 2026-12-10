import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { CourseDetailView, CourseSummaryCard } from './components/CourseBlock';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TopBar } from './components/TopBar';
import {
  AuthProvider,
  USER_DATA_CACHE_PREFIX,
  useAuth,
} from './context/AuthContext';
import {
  distributeDynamicWeights,
  type CourseData,
  type GradeItemData,
  type GroupMode,
} from './lib/gradeMath';
import {
  BLUEPRINT_LIMITS,
  generateSafeDocId,
  roundTo,
} from './lib/validation';
import {
  addGradeItem,
  addSiblingToGroup,
  createCourse,
  createEvaluationGroup,
  deleteCourse,
  deleteGradeItem,
  subscribeCourseItems,
  subscribeCourses,
  updateCourse,
  updateDynamicGroupWeight,
  updateGradeItemDetails,
  updateGradeItemScore,
} from './services/gradeService';

const GUEST_STORAGE_KEY = 'califica_guest_courses_v1';

interface LocalCourseStore {
  courses: CourseData[];
  itemsByCourse: Record<string, GradeItemData[]>;
}

function loadLocalStore(key: string): LocalCourseStore {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { courses: [], itemsByCourse: {} };
    const parsed = JSON.parse(raw) as LocalCourseStore;
    if (!Array.isArray(parsed.courses)) {
      return { courses: [], itemsByCourse: {} };
    }
    return {
      courses: parsed.courses,
      itemsByCourse: parsed.itemsByCourse || {},
    };
  } catch {
    return { courses: [], itemsByCourse: {} };
  }
}

function saveLocalStore(key: string, store: LocalCourseStore) {
  try {
    localStorage.setItem(key, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function GradeCalculatorApp() {
  const {
    user,
    profile,
    authReady,
    authBusy,
    authError,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const [courses, setCourses] = useState<CourseData[]>([]);
  const [itemsByCourse, setItemsByCourse] = useState<
    Record<string, GradeItemData[]>
  >({});
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [isAddingCourse, setIsAddingCourse] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const migratingRef = useRef(false);

  if (fatalError) {
    throw fatalError;
  }

  const activeStorageKey = user
    ? `${USER_DATA_CACHE_PREFIX}${user.uid}`
    : GUEST_STORAGE_KEY;

  // Keep signed-in user cache synchronized in localStorage for instant offline launches
  const persistCurrentCache = useCallback(
    (nextCourses: CourseData[], nextItems: Record<string, GradeItemData[]>) => {
      saveLocalStore(activeStorageKey, {
        courses: nextCourses,
        itemsByCourse: nextItems,
      });
    },
    [activeStorageKey]
  );

  // Handle Android / Browser Back gesture when viewing a course screen
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const stateCourseId =
        e.state && typeof e.state === 'object' && 'calificaCourseId' in e.state
          ? (e.state.calificaCourseId as string | null)
          : null;
      setSelectedCourseId(stateCourseId ?? null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const openCourseScreen = useCallback((courseId: string) => {
    setSelectedCourseId(courseId);
    try {
      window.history.pushState({ calificaCourseId: courseId }, '');
    } catch {
      // Ignore history errors in restricted contexts
    }
    window.scrollTo(0, 0);
  }, []);

  const closeCourseScreen = useCallback(() => {
    const hasHistoryEntry =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state === 'object' &&
      'calificaCourseId' in window.history.state;
    setSelectedCourseId(null);
    if (hasHistoryEntry) {
      try {
        window.history.back();
      } catch {
        // Already cleared state above
      }
    }
    window.scrollTo(0, 0);
  }, []);

  // Migrate any guest courses created before signing in into Firestore once online & authenticated
  useEffect(() => {
    if (!authReady || !user || migratingRef.current || !isOnline()) return;
    const guest = loadLocalStore(GUEST_STORAGE_KEY);
    if (guest.courses.length === 0) return;

    migratingRef.current = true;
    (async () => {
      try {
        for (const gCourse of guest.courses) {
          const gItems = guest.itemsByCourse[gCourse.id] || [];
          const newCourseId = await createCourse({
            ownerId: user.uid,
            name: gCourse.name,
            code: gCourse.code || '',
            term: gCourse.term || '',
            maxGrade: 100,
            passingGrade: roundTo(
              Math.min(Math.max(gCourse.passingGrade ?? 70, 0), 100),
              2
            ),
            credits: 0,
          });
          for (let idx = 0; idx < gItems.length; idx += 1) {
            const it = gItems[idx];
            await addGradeItem({
              courseId: newCourseId,
              ownerId: user.uid,
              name: it.name,
              weight: it.weight,
              score: it.score,
              order: idx,
              groupId: it.groupId,
              groupName: it.groupName,
              groupMode: it.groupMode,
              groupWeight: it.groupWeight,
            });
          }
        }
        saveLocalStore(GUEST_STORAGE_KEY, { courses: [], itemsByCourse: {} });
      } catch {
        // Keep guest store if migration failed
      } finally {
        migratingRef.current = false;
      }
    })();
  }, [authReady, user]);

  // Load local cache immediately, then subscribe to Firestore when signed in
  useEffect(() => {
    if (!authReady) return;

    const cached = loadLocalStore(activeStorageKey);
    if (!user) {
      setCourses(cached.courses);
      setItemsByCourse(cached.itemsByCourse);
      setLoadingCourses(false);
      return;
    }

    // Hydrate cached courses right away so offline opens work with zero delay
    if (cached.courses.length > 0 || !isOnline()) {
      setCourses(cached.courses);
      setItemsByCourse(cached.itemsByCourse);
      setLoadingCourses(false);
    } else {
      setLoadingCourses(true);
    }

    const unsubscribe = subscribeCourses(
      user.uid,
      (list) => {
        setCourses(list);
        setLoadingCourses(false);
        setItemsByCourse((prevItems) => {
          saveLocalStore(`${USER_DATA_CACHE_PREFIX}${user.uid}`, {
            courses: list,
            itemsByCourse: prevItems,
          });
          return prevItems;
        });
      },
      (err) => setFatalError(err)
    );

    return () => unsubscribe();
  }, [authReady, user, activeStorageKey]);

  // Subscribe to each course's evaluations in Firestore when authenticated
  useEffect(() => {
    if (!user || courses.length === 0) {
      if (user && courses.length === 0 && !loadingCourses) {
        setItemsByCourse({});
      }
      return;
    }

    const unsubscribers = courses.map((course) =>
      subscribeCourseItems(
        course.id,
        user.uid,
        (items) => {
          setItemsByCourse((prev) => {
            if (
              !isOnline() &&
              items.length === 0 &&
              (prev[course.id]?.length ?? 0) > 0
            ) {
              return prev;
            }
            const next = { ...prev, [course.id]: items };
            saveLocalStore(`${USER_DATA_CACHE_PREFIX}${user.uid}`, {
              courses,
              itemsByCourse: next,
            });
            return next;
          });
        },
        (err) => setFatalError(err)
      )
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [user, courses, loadingCourses]);

  // If the selected course no longer exists (e.g. signed out or deleted), return to list
  useEffect(() => {
    if (
      selectedCourseId &&
      !loadingCourses &&
      !courses.some((c) => c.id === selectedCourseId)
    ) {
      setSelectedCourseId(null);
    }
  }, [selectedCourseId, courses, loadingCourses]);

  const handleCreateCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const trimmed = newCourseName.trim();
    if (!trimmed) {
      setCreateError('Escribe el nombre del curso.');
      return;
    }

    setCreatingCourse(true);
    try {
      const newId = generateSafeDocId('crs');
      const newCourse: CourseData = {
        id: newId,
        ownerId: user ? user.uid : 'guest',
        name: trimmed.slice(0, BLUEPRINT_LIMITS.COURSE_NAME_MAX),
        code: '',
        term: '',
        maxGrade: 100,
        passingGrade: 70,
        credits: 0,
        createdAtMs: Date.now(),
      };

      const nextCourses = [...courses, newCourse];
      const nextItems = { ...itemsByCourse, [newId]: [] };
      setCourses(nextCourses);
      setItemsByCourse(nextItems);
      persistCurrentCache(nextCourses, nextItems);

      if (user) {
        const writePromise = createCourse({
          courseId: newId,
          ownerId: user.uid,
          name: trimmed,
          code: '',
          term: '',
          maxGrade: 100,
          passingGrade: 70,
          credits: 0,
        });
        if (isOnline()) {
          await writePromise;
        } else {
          void writePromise.catch(() => {});
        }
      }

      setNewCourseName('');
      setIsAddingCourse(false);
      openCourseScreen(newId);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'No se pudo crear el curso.'
      );
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleUpdateCourseNameAndTarget = async (
    courseId: string,
    name: string,
    targetGrade: number
  ) => {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return;

    const nextCourses = courses.map((c) =>
      c.id === courseId
        ? { ...c, name, maxGrade: 100, passingGrade: targetGrade }
        : c
    );
    setCourses(nextCourses);
    persistCurrentCache(nextCourses, itemsByCourse);

    if (user) {
      const writePromise = updateCourse(courseId, {
        name,
        code: course.code,
        term: course.term,
        maxGrade: 100,
        passingGrade: targetGrade,
        credits: course.credits,
      });
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    const knownItemIds = (itemsByCourse[courseId] || []).map((it) => it.id);
    const nextCourses = courses.filter((c) => c.id !== courseId);
    const nextItems = { ...itemsByCourse };
    delete nextItems[courseId];
    setCourses(nextCourses);
    setItemsByCourse(nextItems);
    persistCurrentCache(nextCourses, nextItems);
    closeCourseScreen();

    if (user) {
      const writePromise = deleteCourse(courseId, user.uid, knownItemIds);
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  const handleCreateEvaluationGroup = async (
    courseId: string,
    payload: {
      baseName: string;
      mode: GroupMode;
      weight: number;
      count: number;
    }
  ) => {
    const currentItems = itemsByCourse[courseId] || [];
    const groupId = generateSafeDocId('grp');
    const itemIds = Array.from({ length: payload.count }, () =>
      generateSafeDocId('itm')
    );
    const weights =
      payload.mode === 'dynamic'
        ? distributeDynamicWeights(payload.weight, payload.count)
        : Array.from({ length: payload.count }, () => payload.weight);

    const created: GradeItemData[] = Array.from(
      { length: payload.count },
      (_, i) => ({
        id: itemIds[i],
        courseId,
        ownerId: user ? user.uid : 'guest',
        name:
          payload.count === 1 && payload.mode === 'fixed'
            ? payload.baseName
            : `${payload.baseName} ${i + 1}`,
        weight: weights[i],
        score: null,
        order: currentItems.length + i,
        groupId,
        groupName: payload.baseName,
        groupMode: payload.mode,
        groupWeight: payload.weight,
      })
    );

    const nextItems = {
      ...itemsByCourse,
      [courseId]: [...currentItems, ...created],
    };
    setItemsByCourse(nextItems);
    persistCurrentCache(courses, nextItems);

    if (user) {
      const writePromise = createEvaluationGroup({
        courseId,
        ownerId: user.uid,
        baseName: payload.baseName,
        mode: payload.mode,
        weight: payload.weight,
        count: payload.count,
        startingOrder: currentItems.length,
        groupId,
        itemIds,
      });
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  const handleAddSiblingToGroup = async (
    courseId: string,
    groupItems: GradeItemData[]
  ) => {
    if (groupItems.length === 0) return;
    const currentItems = itemsByCourse[courseId] || [];
    const first = groupItems[0];
    const groupId = first.groupId || generateSafeDocId('grp');
    const baseName = first.groupName || first.name.replace(/\s+\d+$/, '');
    const mode: GroupMode = first.groupMode || 'fixed';
    const groupWeight = first.groupWeight ?? first.weight;
    const newItemId = generateSafeDocId('itm');

    const newItem: GradeItemData = {
      id: newItemId,
      courseId,
      ownerId: user ? user.uid : 'guest',
      name: `${baseName} ${groupItems.length + 1}`,
      weight: groupWeight,
      score: null,
      order: currentItems.length,
      groupId,
      groupName: baseName,
      groupMode: mode,
      groupWeight,
    };

    let updatedList = [...currentItems, newItem];
    if (mode === 'dynamic') {
      const weights = distributeDynamicWeights(
        groupWeight,
        groupItems.length + 1
      );
      const idsInGroup = [...groupItems.map((g) => g.id), newItem.id];
      updatedList = updatedList.map((it) => {
        const pos = idsInGroup.indexOf(it.id);
        return pos === -1 ? it : { ...it, weight: weights[pos] };
      });
    }

    const nextItems = { ...itemsByCourse, [courseId]: updatedList };
    setItemsByCourse(nextItems);
    persistCurrentCache(courses, nextItems);

    if (user) {
      const writePromise = addSiblingToGroup({
        courseId,
        ownerId: user.uid,
        groupItems,
        nextOrder: currentItems.length,
        itemId: newItemId,
      });
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  const handleUpdateDynamicGroupWeight = async (
    courseId: string,
    groupItems: GradeItemData[],
    newTotalWeight: number
  ) => {
    const weights = distributeDynamicWeights(newTotalWeight, groupItems.length);
    const idsInGroup = groupItems.map((g) => g.id);
    const updatedList = (itemsByCourse[courseId] || []).map((it) => {
      const pos = idsInGroup.indexOf(it.id);
      return pos === -1
        ? it
        : { ...it, weight: weights[pos], groupWeight: newTotalWeight };
    });
    const nextItems = { ...itemsByCourse, [courseId]: updatedList };
    setItemsByCourse(nextItems);
    persistCurrentCache(courses, nextItems);

    if (user) {
      const writePromise = updateDynamicGroupWeight(
        courseId,
        groupItems,
        newTotalWeight
      );
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  const handleUpdateItemDetails = async (
    courseId: string,
    itemId: string,
    details: { name: string; weight: number; order: number }
  ) => {
    const nextList = (itemsByCourse[courseId] || []).map((it) =>
      it.id === itemId
        ? {
            ...it,
            name: details.name,
            weight: details.weight,
            order: details.order,
          }
        : it
    );
    const nextItems = { ...itemsByCourse, [courseId]: nextList };
    setItemsByCourse(nextItems);
    persistCurrentCache(courses, nextItems);

    if (user) {
      const writePromise = updateGradeItemDetails(courseId, itemId, details);
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  const handleUpdateItemScore = async (
    courseId: string,
    itemId: string,
    score: number | null
  ) => {
    const nextList = (itemsByCourse[courseId] || []).map((it) =>
      it.id === itemId ? { ...it, score } : it
    );
    const nextItems = { ...itemsByCourse, [courseId]: nextList };
    setItemsByCourse(nextItems);
    persistCurrentCache(courses, nextItems);

    if (user) {
      const writePromise = updateGradeItemScore(courseId, itemId, score);
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  const handleDeleteItem = async (
    courseId: string,
    itemId: string,
    remainingGroupSiblings?: GradeItemData[]
  ) => {
    let nextList = (itemsByCourse[courseId] || []).filter(
      (it) => it.id !== itemId
    );
    if (
      remainingGroupSiblings &&
      remainingGroupSiblings.length > 0 &&
      remainingGroupSiblings[0].groupMode === 'dynamic'
    ) {
      const groupTotal = remainingGroupSiblings[0].groupWeight ?? 0;
      const weights = distributeDynamicWeights(
        groupTotal,
        remainingGroupSiblings.length
      );
      const ids = remainingGroupSiblings.map((s) => s.id);
      nextList = nextList.map((it) => {
        const pos = ids.indexOf(it.id);
        return pos === -1 ? it : { ...it, weight: weights[pos] };
      });
    }
    const nextItems = { ...itemsByCourse, [courseId]: nextList };
    setItemsByCourse(nextItems);
    persistCurrentCache(courses, nextItems);

    if (user) {
      const writePromise = deleteGradeItem(
        courseId,
        itemId,
        remainingGroupSiblings
      );
      if (isOnline()) {
        await writePromise;
      } else {
        void writePromise.catch(() => {});
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-sm text-slate-500">Cargando...</div>
      </div>
    );
  }

  const activeCourse = selectedCourseId
    ? courses.find((c) => c.id === selectedCourseId) || null
    : null;

  if (activeCourse) {
    return (
      <>
        <CourseDetailView
          key={activeCourse.id}
          course={activeCourse}
          items={itemsByCourse[activeCourse.id] || []}
          onBack={closeCourseScreen}
          onUpdateCourseNameAndTarget={handleUpdateCourseNameAndTarget}
          onDeleteCourse={handleDeleteCourse}
          onCreateEvaluationGroup={handleCreateEvaluationGroup}
          onAddSiblingToGroup={handleAddSiblingToGroup}
          onUpdateDynamicGroupWeight={handleUpdateDynamicGroupWeight}
          onUpdateItemDetails={handleUpdateItemDetails}
          onUpdateItemScore={handleUpdateItemScore}
          onDeleteItem={handleDeleteItem}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="h-dvh bg-[#F8FAFC] flex flex-col overflow-hidden">
      <TopBar
        isAuthenticated={Boolean(user)}
        profile={profile}
        fallbackName={user?.displayName}
        authBusy={authBusy}
        onSignIn={signInWithGoogle}
        onSignOut={signOutUser}
      />

      <main className="flex-1 min-h-0 max-w-5xl w-full mx-auto px-4 sm:px-6 py-3 sm:py-5 flex flex-col gap-2.5 sm:gap-3">
        {authError && (
          <div className="shrink-0 p-3 text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-xs font-medium underline shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Stacked Horizontal Course Cards (Contained inside fixed viewport) */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
          {loadingCourses ? (
            <div className="h-20 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : (
            courses.map((course) => (
              <CourseSummaryCard
                key={course.id}
                course={course}
                items={itemsByCourse[course.id] || []}
                onOpen={() => openCourseScreen(course.id)}
              />
            ))
          )}
        </div>

        {/* Bottom Horizontal "Añadir curso" Button or Inline Form anchored at bottom */}
        <div className="shrink-0 pt-1">
          {!isAddingCourse ? (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setIsAddingCourse(true);
              }}
              className="w-full py-3.5 px-5 bg-white border border-slate-300 hover:border-[#1D4ED8] hover:bg-blue-50/30 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold text-slate-800 hover:text-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <Plus className="w-4 h-4" />
              Añadir curso
            </button>
          ) : (
            <form
              onSubmit={handleCreateCourseSubmit}
              className="w-full bg-white border border-slate-300 rounded-xl p-3.5 space-y-2.5"
            >
              {createError && (
                <div className="p-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                  {createError}
                </div>
              )}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="text"
                  autoFocus
                  maxLength={BLUEPRINT_LIMITS.COURSE_NAME_MAX}
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  placeholder="Nombre del curso (ej. Cálculo I, Física General...)"
                  aria-label="Nombre del curso"
                  className="flex-1 px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingCourse(false);
                      setNewCourseName('');
                      setCreateError(null);
                    }}
                    className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={creatingCourse}
                    className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {creatingCourse ? 'Creando...' : 'Crear curso'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <GradeCalculatorApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}

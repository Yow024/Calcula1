# Security Specification — Califica

## 1. Data Invariants
1. **Owner-Only Isolation**: Every `UserProfile` (`users/{userId}`), `Course` (`courses/{courseId}`), and `GradeItem` (`courses/{courseId}/items/{itemId}`) belongs strictly to a single verified user (`request.auth.uid`). No other user can read, list, create, update, or delete another user's records.
2. **Master Gate Relational Sync**: A `GradeItem` under `courses/{courseId}/items/{itemId}` cannot be created, read individually, updated, or deleted unless the parent `courses/{courseId}` document exists and has `ownerId == request.auth.uid`, and `incoming().courseId == courseId`.
3. **Immutable Ownership & Creation Timestamps**: `ownerId`, `uid`, `courseId`, and `createdAt` are immutable once created. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Strict Volumetric & Type Boundaries**: All strings enforce exact `minLength`/`maxLength` limits matching `firebase-blueprint.json`, IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), weights are bounded `[0, 100]`, grades are bounded `[0, 1000]`, and `passingGrade <= maxGrade`.
5. **No Ghost Fields**: Every `create` validates exact `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` validates `isValid[Entity](incoming())` and explicit action-based `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Course Read**: `get` on `courses/course-1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Course Read/List**: `list` on `courses` without `where('ownerId', '==', auth.uid)` or querying another user's `ownerId` -> `PERMISSION_DENIED`.
3. **PII Blanket Read**: `get` on `users/otherUserId` by authenticated non-owner -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: `create` on `courses/c1` with `auth.token.email_verified == false` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: `create` on `courses/c1` where `ownerId != request.auth.uid` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: `create` or `update` on `courses/c1` containing extra field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Orphaned GradeItem Write**: `create` on `courses/nonExistentCourse/items/i1` -> `PERMISSION_DENIED` (`exists()` / `get()` Master Gate fails).
8. **Cross-Course GradeItem Injection**: `create` on `courses/otherUsersCourse/items/i1` even with `ownerId: request.auth.uid` -> `PERMISSION_DENIED` (parent course owner mismatch).
9. **Path Variable Poisoning**: `create` on `courses/bad$id!!` -> `PERMISSION_DENIED` (`isValidId()` regex mismatch).
10. **Client-Forged Timestamp**: `create` or `update` on `courses/c1` with `createdAt: new Date(0)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
11. **Out-of-Bounds Weight / Resource Exhaustion**: `create` on `courses/c1/items/i1` with `weight: 250` or `name: 'x'.repeat(500)` -> `PERMISSION_DENIED`.
12. **Immortal Field Mutation**: `update` on `courses/c1` changing `ownerId` or `createdAt` -> `PERMISSION_DENIED`.

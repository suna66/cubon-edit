# Implementation Completeness & Check-Logic Audit Checklist (`mk-audit`)

Use this checklist to catch subtle implementation omissions and missing defensive checks when comparing specs/design docs against code.

## 1. Spec-to-Code Completeness Traps
- **Unwired Layers:**
  - Frontend form/button exists, but submits to a stub, wrong endpoint, or drops fields.
  - Backend route/service exists, but is not registered in the router/DI container/scheduler or never called.
  - DB column/migration exists, but value is never read, written, or serialized in API responses.
- **Incomplete Branches & Edge Flows:**
  - Create/Read implemented, but Update/Delete/Cancel/Restore/Search/Sort/Pagination/Export omitted or hardcoded.
  - Success path implemented, but specified error codes, validation messages, retries, or compensating rollbacks missing.
  - Specified side effects missing: audit logs, notifications/emails, webhooks, cache invalidation, metrics/events.
- **Leftover Placeholders:** `TODO`, `FIXME`, `NotImplemented`, mock/hardcoded responses, skipped tests, commented-out guards, temporary feature flags left off/on.
- **Specification Contract Drift & Change-Impact Staleness:**
  - Field names, types, nullability, enum strings, date/timezone formats, HTTP status codes, or default values differ from the design doc.
  - Calculation/rounding/tax/cutoff rules differ at boundaries (e.g., `<` vs `<=`, UTC vs local time, inclusive vs exclusive end dates).
  - Updated interfaces/APIs leave callers, serializers, or regression tests referring to superseded behavior (`Stale`).
  - Changed data structures miss migrations, backfill, or backward-compatibility handling; changed auth/permission rules miss updated guards.
- **Evidence Quality Reminder:** Do not establish traceability merely from similar naming. Require demonstrable code paths (`Direct`) or strong contextual alignment (`Indirect`); separate spec ambiguity (`Ambiguous`) from confirmed implementation defects (`Diverged` / `Missing`), and never inflate severity without concrete trigger and impact.

## 2. Missing Check-Logic & Defensive Guard Categories (High-Risk Areas)

### A. Input & Payload Validation Checks
- Missing **required field** checks (`undefined`, `null`, empty string `""`, whitespace-only `"   "`).
- Missing **type / format / enum** checks (accepting arbitrary strings where enum/UUID/ISO-8601 date/email/URL is specified).
- Missing **length & numeric range** checks (`min`/`max` chars, negative numbers, `0`, `NaN`, `Infinity`, decimal precision/scale, integer overflow).
- Missing **cross-field & date-range** checks (`startDate <= endDate`, conditional required fields when another flag is set, password confirmation match).
- Missing **collection & upload limits** (unbounded array length, page size `limit=999999`, file size/MIME/extension/filename sanitization).

### B. Client-Only Validation (Trust-Boundary Gap)
- Validation exists only in HTML attributes (`required`, `maxlength`), React/Vue form schemas, or frontend route guards, while the backend API endpoint or server action accepts invalid/unauthorized payloads directly.
- TypeScript types or OpenAPI schemas document constraints, but runtime validation (e.g., Zod, Pydantic, Bean Validation, Go validator) is not actually invoked at the API boundary.

### C. Authentication, Authorization & Scope Checks
- Missing authentication middleware on newly added endpoints, batch triggers, or internal-looking routes.
- Missing **role / permission** check (authenticated standard user can invoke admin/manager/operator actions).
- Missing **object-level ownership / tenant check** (user A can read, update, or delete user B's or tenant B's resource by supplying its ID—including nested child IDs like `/orders/:id/items/:itemId`).
- Missing check on **referenced foreign IDs** (e.g., attaching another tenant's `categoryId`/`fileId` when creating a record).

### D. State Transition & Precondition Guards
- Missing **existence check** (operating on non-existent ID causes `500` / silent no-op instead of specified `404`).
- Missing **soft-delete / archived / disabled status check** (deleted or inactive records can still be fetched, edited, or linked).
- Missing **state-machine guard** (e.g., allowing refund on an unpaid order, editing after submission/approval, cancelling after shipment, re-approving an already rejected item).
- Missing **prerequisite check** (skipping step 1 and calling step 2 endpoint directly).

### E. Concurrency, Uniqueness & Idempotency Checks
- Missing **duplicate / uniqueness check** (app checks before insert without DB unique constraint, or fails with raw `500` instead of specified `409 Conflict`).
- Missing **idempotency / double-submit protection** on payments, transfers, invitations, webhook consumers, or async job retries.
- Missing **atomic check-then-act / locking** on quotas, stock/inventory, balances, or coupon redemptions (race condition allows overselling or exceeding limits under concurrent requests).
- Missing **transaction boundary** across multi-table writes (partial update committed when a later step fails).

### F. Boundary, Null & Error-Handling Checks
- Unhandled `null` / `undefined` / empty list results (e.g., `list[0]` without length check, division by `0` when count is `0`).
- Off-by-one errors on limits, quotas, pagination offsets, or expiration timestamps (`now > expiresAt` vs `now >= expiresAt`).
- Unchecked external API/DB/queue failures (swallowed exceptions `catch {}`, missing response schema validation, missing timeouts).
- Missing test coverage for negative/boundary cases: confirm whether tests actually verify the failure/rejection paths, not just happy paths.

## 3. Report Structure (`mk-audit` Output Format)

Localize headings to match the output language:

1. **Audit Executive Summary:** Coverage `mapped / applicable`, counts by status (`Implemented (static)` / `Partially Implemented` / `Missing` / `Diverged` / `Stale` / `Ambiguous` / `Unverified`), total **Check-Logic Gaps**, and top release blockers.
2. **Missing Implementations, Spec Divergences & Stale Behavior:** Ordered `Critical` → `Low`; each item includes: `AUD-XX` | Severity | Confidence | Status | Spec Ref (`path:section`) | Code Ref / Searched Scope | Gap Details & Impact | Recommended Fix.
3. **Check-Logic & Guard Audit (Focused Findings):** Grouped by the 6 categories above, explicitly noting `Spec-Explicit` vs `Implicit Guard Gap`.
4. **Full Requirement Traceability Matrix:** Table (`Audit ID | Spec Source | Requirement / Rule Summary | Status | Evidence Strength (Direct/Indirect/Unverified) | Code Evidence | Test Coverage Note`).
5. **Scope Coverage, Spec Ambiguities & Unverified Areas:** Inspected docs/code paths, uninspected areas, and contradictory/underspecified points in the design docs.

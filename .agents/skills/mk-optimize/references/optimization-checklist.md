# Optimization & Simplification Inspection Checklist (`mk-optimize`)

Use this checklist to identify redundant implementation, unnecessary complexity, and credible performance or resource-efficiency improvements. Apply categories only where relevant, establish an actual code path for every candidate, and verify that proposed changes preserve observable behavior.

## 1. Unnecessary & Duplicate Implementation
- Duplicated business logic, transformations, validation, or data mapping with inconsistent copies.
- Unused exports, unreachable branches, obsolete adapters, and redundant wrappers or layers; verify external/dynamic consumers before recommending removal.
- Repeated calculations, allocations, parsing, serialization, or conversions that can be eliminated cleanly.
- Overengineered abstractions, excessive indirection, unnecessary generic frameworks, state that can be derived, and redundant dependencies.
- Distinguish intentional separation (trust boundaries, independent domains, compatibility) from harmful duplication.

## 2. Algorithm & Data Structure Efficiency
- Nested scans, repeated `find`/`filter` inside loops, avoidable sorting, or quadratic joins; consider `Map`/`Set` only when data size justifies it.
- Excessive copies, deep clones, intermediate arrays, eager computation, and repeated expensive parsing.
- Missing bounds, unbounded iteration, and unnecessary processing of entire datasets.

## 3. Frontend & Browser
- React render propagation, expensive derived state, effects that refetch or loop, unstable dependencies, redundant state, and uncleaned listeners/timers.
- Large lists without virtualization when scale warrants it; blocking main-thread work.
- Oversized bundles, duplicate libraries, unnecessary eager imports, unoptimized media, and excess network requests.
- Avoid blanket memoization; compare its complexity/memory cost against measured rerender or compute cost.

## 4. API, Backend & I/O
- Repeated/serial independent network calls, excessive round trips, redundant serialization, blocking I/O, and unnecessary polling.
- Unbounded concurrency, missing backpressure, retries amplifying load, connection/client recreation, and missing timeout or cancellation handling.
- Evaluate cache invalidation, authorization scope, idempotency, and consistency before recommending caching, batching, or parallelizing.

## 5. Data Persistence
- N+1 queries, full table scans, overfetching, missing pagination, redundant queries, oversized transaction scopes, and connection-pool churn.
- Recommend indexes only with query predicates, cardinality, and write overhead in mind; request `EXPLAIN ANALYZE` evidence when needed.

## 6. Memory & Resources
- Retained references, listener/subscription leaks, unclosed handles, large in-memory materializations, and excess object churn.
- Distinguish legitimate long-lived caches from leaks; assess memory growth and eviction policy.

## 7. Measurement & Verification
- Static evidence: `path:line`, callers, and relevant test/config references.
- Runtime evidence (only if supplied or separately authorized): React Profiler, Chrome Performance/Lighthouse, Node.js CPU/heap profiles, database query plans, request tracing, or repeatable benchmarks.
- Choose metrics matching the claim: p50/p95 latency, request count, DB query count, CPU time, allocations/heap, render count, bundle bytes, or throughput.
- Define comparable workloads and before/after conditions; require regression tests for externally observable behavior.
- Label each finding `Confirmed static`, `Potential`, or `Needs measurement`. Static proof of redundant computation is not proof of user-visible speedup.

## 8. Report Structure (`mk-optimize` Output Format)

Localize headings to match the output language:

1. **Executive Summary:** Target paths, depth mode, languages, inspected/excluded scope, finding counts by Priority and Evidence Level, top 3 opportunities, and major limitations.
2. **Prioritized Findings (`OPT-001`, ...):** Ordered `High` → `Low`; each item includes: Title, Category, Priority, Evidence Level, Recommendation, **Observed Evidence** (`path:line` + symbol + verified path), **Why Reconsider**, **Suggested Change** (minimal approach, not an automatic patch), **Expected Benefit** (qualitative unless measured), **Trade-offs / Risks**, and **Verification** (regression tests + measurement method/metrics).
3. **Recommendation Summary:** Group `Apply`, `Consider`, and `Skip` (include `Skip` only for considered patterns with clear rationale not to optimize).
4. **Coverage & Limitations:** Inspected folders/batches, excluded/unreadable paths, unverified hypotheses, and performance questions requiring measurement.

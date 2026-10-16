# Casino Capture Animation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show casino and laistokasino captures as a clear played-card, group-by-group sum, and collection sequence on web and iOS.

**Architecture:** The authoritative engine adds deterministic `captureGroups` and `captureValue` metadata to each public capture event while preserving the existing flat `take` contract. Both clients translate that metadata into staged card flights; old events without metadata fall back to one group. Normal motion uses 0.4–0.6 second opponent phases and a faster local-player sequence, while Reduce Motion keeps a short presentation.

**Tech Stack:** TypeScript, Vitest, React, SwiftUI, Swift Testing

**Spec:** `SPEC.md` §10 and `rules/casino.md` / `rules/laistocasino.md`

## Global Constraints

- Do not change unresolved game rules, including casino forced capture.
- Preserve hidden-information boundaries: capture metadata may contain only cards already public in the capture event.
- Preserve existing event ordering and result-delay behavior.
- Keep the full opponent capture presentation at or below roughly three seconds.

## Review Focus

- A capture containing both a same-value card and a sum (for example 9 and 4+5) must produce two distinct stages.
- Ace, spade-two, and diamond-ten use table values 1, 2, and 10 in displayed sums.
- The local player's capture is faster than an opponent's capture.
- Reduce Motion retains a short understandable capture presentation.
- Events without the new metadata remain renderable without a crash.

---

### Task 1: Engine capture event groups

**Files:**
- Modify: `engine/src/games/kasino.ts`
- Modify: `engine/src/games/laistokasino.ts`
- Test: `engine/test/games/kasino.test.ts`
- Test: `engine/test/games/laistokasino.test.ts`

**Interfaces:**
- Produces: capture events with `captureGroups: Card[][]` and `captureValue: number` in addition to `take: Card[]`.

- [x] Write failing tests for a capture composed of a singleton group and a sum group.
- [x] Run the focused engine tests and verify the new assertions fail because the metadata is absent.
- [x] Implement deterministic grouping and emit it from both games.
- [x] Run the focused engine tests and verify they pass.

### Task 2: Web staged capture presentation

**Files:**
- Modify: `web/src/game/flights.ts`
- Modify: `web/src/game/useFlights.ts`
- Modify: `web/src/components/FlightLayer.tsx`
- Modify: `web/src/styles.css`
- Test: `web/test/flights.test.ts`
- Test: `web/test/dom/takeflights.test.tsx`

**Interfaces:**
- Consumes: engine capture event `captureGroups` and `captureValue`.
- Produces: staged flights with per-flight duration, hold, offsets, emphasis, and an optional sum cue.

- [x] Write failing planner and DOM tests for opponent stages, sum text, local-player speed, legacy fallback, and Reduce Motion.
- [x] Run focused web tests and verify the expected failures.
- [x] Implement the staged timeline and visual treatment.
- [x] Run focused web tests and verify they pass.

### Task 3: iOS staged capture presentation and project handoff

**Files:**
- Modify: `ios/KorttipeliKit/Sources/KorttipeliUI/CardFlights.swift`
- Modify: `ios/KorttipeliKit/Sources/KorttipeliUI/FlightLayer.swift`
- Test: `ios/KorttipeliKit/Tests/KorttipeliUITests/CardFlightsTests.swift`
- Modify: `PROGRESS.md`

**Interfaces:**
- Consumes: the same capture event metadata as web.
- Produces: equivalent SwiftUI staged flights and sum cue behavior.

- [x] Write failing Swift planner tests for stage order, timing, local speed, fallback, and Reduce Motion.
- [x] Run the focused Swift tests and verify the expected failures.
- [x] Implement the staged SwiftUI timeline.
- [x] Run focused tests, then full TypeScript tests, typecheck, web build, lint, and the full Swift package tests.
- [x] Update `PROGRESS.md`, inspect the final diff, and commit all scoped changes.

### Task 4: Laistokasino Q+A bot regression and shared validation path

- [x] Reproduce the K trail bug with the exact Q, A, 9, 10, A table.
- [x] Make Laistokasino face cards numeric in sums and reject the illegal K trail.
- [x] Assert every bot choice belongs to engine `legalMoves` and is accepted by engine `apply`.
- [x] Assert illegal bot and human moves use the same `GameSession.commit` validation and error.

# Route Planning UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor the route-planning page into a result-first GIS layout with a top bar, upgraded route library, map overlays, and a fixed right-side planning panel while preserving existing planning behavior.

**Architecture:** Keep existing route-planning and Cesium logic in place, then layer a new shell around it. Move presentation-specific mapping into a shared UI utility module so the sidebar, overlays, status bar, and planning summary stay consistent.

**Tech Stack:** Vue 3 SFCs, Pinia, Vite, Cesium, SCSS

---

### Task 1: Create shared UI summary helpers

**Files:**
- Create: `frontend/src/utils/planningUi.test.js`
- Create: `frontend/src/utils/planningUi.js`

- [ ] Write a failing test for planning summary metrics and warning derivation.
- [ ] Run `node --test frontend/src/utils/planningUi.test.js` and confirm it fails for the expected missing implementation.
- [ ] Implement the minimal helper functions used by the sidebar, overlays, and planning conclusion card.
- [ ] Re-run `node --test frontend/src/utils/planningUi.test.js` and confirm it passes.

### Task 2: Restructure the main route-planning shell

**Files:**
- Modify: `frontend/src/views/MainPage.vue`
- Modify: `frontend/src/views/MainPage.scss`

- [ ] Introduce a top system bar, a dedicated workspace row, and a map stage wrapper around the existing Cesium viewer.
- [ ] Add layout classes for “result-first” presentation and reserve fixed space for the right-side planning panel.
- [ ] Wire new derived props into the sidebar, top bar, overlays, and status bar.

### Task 3: Add new presentation components

**Files:**
- Create: `frontend/src/components/layout/TopSystemBar.vue`
- Create: `frontend/src/components/planning/PlanningResultOverlay.vue`
- Create: `frontend/src/components/planning/PlanningLegendCard.vue`

- [ ] Implement a compact top system bar that exposes page context and system readiness.
- [ ] Implement a map overlay for result metrics, warnings, and selected-route summary.
- [ ] Implement a legend/status card for map layers and semantic color mapping.

### Task 4: Upgrade existing UI components

**Files:**
- Modify: `frontend/src/components/layout/SecondarySidebar.vue`
- Modify: `frontend/src/components/layout/StatusBar.vue`
- Modify: `frontend/src/components/planning/PlanningPanel.vue`
- Modify: `frontend/src/components/planning/PlanningResult.vue`
- Modify: `frontend/src/components/map/CesiumViewer.scss`

- [ ] Convert the route library into a searchable, card-based sidebar with persistent quick actions.
- [ ] Expand the status bar into grouped system information.
- [ ] Refactor the planning panel into a fixed right-side control panel with grouped sections.
- [ ] Simplify the right-side result card so it complements, rather than duplicates, the map overlay.
- [ ] Tighten map control styling so it fits the redesigned shell.

### Task 5: Verify the frontend

**Files:**
- No code changes expected unless fixes are needed

- [ ] Run `node --test frontend/src/utils/planningUi.test.js`.
- [ ] Run `npm run build` in `frontend`.
- [ ] Review build or test failures, fix if needed, and rerun verification.

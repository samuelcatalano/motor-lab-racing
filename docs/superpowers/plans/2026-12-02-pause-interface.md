# Pause Interface Implementation Plan

> **Execution:** Native implementation in this session; no subagents and no commit.

**Goal:** Implement the selected compact, contextual pause panel while preserving the live WebGPU scene and garage visual language.

**Architecture:** Keep the existing `#menu`, circuit map, record data, audio mixer, and controls dialog. Add pause-only summary values and one reusable confirmation dialog; scope the new layout to `main[data-mode="pause"]` in a small stylesheet.

**Tech Stack:** Existing HTML, CSS tokens, vanilla JavaScript, Vite, browser-harness.

**Spec:** User attachment `motor-lab-pausa-codex.zip` → `motor-lab-pausa/PROMPT-CODEX.md`, alternative A.

## Global Constraints

- Preserve the garage, kart, camera, physics, renderer, session timer, audio preferences, and saved records.
- Use existing tokens and fonts; add no dependency or render loop.
- Confirm before discarding active session progress; cancellation keeps the race paused.
- Desktop visual validation only at 1280×720, 1440×900, and 1920×1080; no commit.

## Review Focus

- Pausing and resuming preserve the active timer, position, camera, and input state.
- Escape closes an open audio popover or dialog before it resumes the race.
- Confirmation cancellation keeps pause state; acceptance performs the requested restart or garage return.
- Empty lap and record values use a consistent placeholder; conditions reflect the active session.
- The panel remains legible and keeps the kart visible at all three desktop sizes.

---

### Task 1: Shared pause summary and confirmation flow

**Files:** Modify `index.html` and `src/main.js`.

**Interfaces:** Reuse the current track selection, record store, audio details, and controls dialog. Add `renderPauseSummary()` and one confirmation dialog whose `data-action` selects restart or garage return.

- [ ] Add the pause heading, active condition line, tabular lap summary, and accessible confirmation dialog to the shared menu.
- [ ] Populate pause values from the live race and personal record store; keep `—` when a value is absent.
- [ ] Route destructive actions through the dialog only when session time/progress exists; make cancel and Escape preserve pause.
- [ ] Keep existing `mode()`, `reset()`, `returnToGarage()`, input clearing, and timer ownership as the single sources of session behavior.

### Task 2: Alternative A styling

**Files:** Add `src/pause.css`; link it after the existing menu stylesheet in `index.html`.

**Interfaces:** Style only `main[data-mode="pause"]` and the new confirmation dialog; leave garage selectors untouched.

- [ ] Constrain the left panel to 360–420 CSS px with local contrast, aligned real track map, compact controls, and one yellow resume action.
- [ ] Hide the duplicated intro and large brand title; retain the topbar brand, audio access, existing control icon, and current scene framing.
- [ ] Add focus, hover, active, reduced-motion, and dialog states using current tokens.

### Task 3: Desktop verification

**Files:** Screenshots under `docs/visual-evidence/2026-12-02-pause/`.

- [ ] Compare before/after pause screenshots at 1280×720, 1440×900, and 1920×1080.
- [ ] Exercise resume by button and Escape, controls dialog, audio popover, restart/garage confirmation and cancellation, camera toggle, and repeated pause/resume.
- [ ] Run the production build and inspect browser console errors; do not run mobile or duplicate checks.

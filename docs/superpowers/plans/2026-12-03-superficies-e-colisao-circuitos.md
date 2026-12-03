# Superfícies e colisões dos circuitos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify visible surface zones and kart response for zebras, brita, grama and barriers across the 24 circuit layouts.

**Architecture:** `track.js` will expose signed lateral location and a deterministic surface field derived once from detected corners. `world.js` will render the same field the physics queries; `drive.js` will sample the four wheel contacts and resolve contact against visible barrier offsets. Weather and tire feedback will consume the surface kind while the race timer's `offTrack` contract stays unchanged.

**Tech Stack:** JavaScript ES modules, Three.js WebGPU, existing deterministic track samples and seeded surface generation.

**Spec:** [docs/superpowers/specs/2026-12-03-superficies-e-colisao-circuitos-design.md](../specs/2026-12-03-superficies-e-colisao-circuitos-design.md)

## Global Constraints

- Apply the shared behavior to Vale do Cedro and all 23 Nova Odessa layouts.
- Keep track shape, width, lap rules, checkpoints, timer, records, cameras and the dry/wet condition system intact.
- Classify only asphalt, kerb, gravel and grass; do not add a distinct rough-ground zone.
- Align collision offsets to visible tire/guard-rail geometry; do not raycast visual meshes or add invisible barriers in the run-off.
- Do not allocate per-wheel lists/vectors each simulation step.
- Do not add or run tests, builds, or browser checks unless the user asks for implementation verification.

## Review Focus

- Closely adjacent or crossing track sections can select the wrong centerline side; the surface lookup must stay on the nearest valid segment.
- A kart can have wheels on different zones; one wheel changing surface must not relabel the whole kart.
- Irregular gravel widths and skipped tire/rail placements must not leave collision gaps or create phantom walls.
- Wetness must combine with each surface without making grass or gravel unexpectedly grippier than dry asphalt.
- The existing `offTrack` threshold must still invalidate laps at the same rule boundary, independent of collision response.

---

### Task 1: Build shared per-track surface and barrier data

**Files:**
- Create: `src/track-surfaces.js`
- Modify: `src/track.js`

**Interfaces:**
- `createTrackSurfaces(track)` returns `{ curbs, gravel, classify(progress, lateralOffset), barrierAt(progress, side) }`.
- `classify(progress, lateralOffset)` returns exactly one of `'asphalt' | 'kerb' | 'gravel' | 'grass'`.
- `barrierAt(progress, side)` returns the nearest visible barrier descriptor `{ offset, kind }` or `null`; `side` is `-1` or `1`.
- `track.nearest(x, z)` preserves `{ distance, progress }` and adds `offset`, the signed lateral distance using the track tangent.
- `makeTrack()` attaches the generated surface data as `track.surfaces` after computing `corners`.

- [x] **Step 1: Add the track surface field.** Derive kerb bands from inner-corner ranges and gravel bands from outer tight-corner ranges. Keep seeded widths stable per track and expose the exact bands used by rendering and physics.
- [x] **Step 2: Add signed track location.** Extend `nearest()` to compute signed lateral offset from the selected sample tangent without changing its existing distance or progress meaning.
- [x] **Step 3: Derive barrier descriptors.** Represent the currently rendered rail and tire-barrier spans in the surface field so later collision checks use matching progress and lateral offsets.
- [x] **Step 4: Review the returned track object.** Confirm the new fields coexist with existing `curbs`, `corners`, `samples`, `at()` and `nearest()` consumers.

### Task 2: Render curb, gravel and grass from the shared field

**Files:**
- Modify: `src/world.js`
- Consume: `track.surfaces` from Task 1

**Interfaces:**
- Existing world-building entry points remain unchanged.
- `gravelTraps()` and `tireBarriers()` consume the deterministic zone and barrier descriptors rather than recreating their boundaries independently.

- [x] **Step 1: Improve kerb readability.** Build zebra ribbons from `track.surfaces.curbs`, retain alternating red/white bands and existing track widths/grid markings, and add a subtle raised/beveled profile that matches the small vibration in physics.
- [x] **Step 2: Improve gravel readability.** Build irregular gravel ribbons and tire placements from `track.surfaces.gravel`; keep a clearly granular, warmer stone contrast and irregular outer edge so it reads differently from asphalt and grass.
- [x] **Step 3: Improve the grass transition.** Preserve seeded grass materials and verge vegetation, add restrained color/density variation near the run-off, and prevent vegetation from entering asphalt, kerbs or gravel.
- [x] **Step 4: Align tire barriers.** Generate the tire stacks from the same barrier descriptors used by collision, with no gaps caused by separately calculated offsets.
- [x] **Step 5: Preserve instancing and lighting behavior.** Keep tire, rail and repeated vegetation rendering instanced/merged; keep the materials compatible with existing day, dusk, night, dry and wet conditions, and do not add one mesh per surface sample.

### Task 3: Apply surface response at each wheel

**Files:**
- Modify: `src/conditions.js`
- Modify: `src/tire-feedback.js`
- Modify: `src/drive.js`
- Consume: `track.surfaces.classify()` from Task 1

**Interfaces:**
- `surfaceWeather(wetness, surface)` replaces the boolean `grass` parameter and returns the existing `{ brake, yaw, grip, drag }` shape.
- `tireFeedback(speed, sideSlip, brake, surface)` replaces the boolean `grass` parameter and returns the existing `{ squeal, smoke, dust }` shape.
- `drive()` continues returning `{ x, z, offTrack }` so `main.js` timer integration does not change.

- [x] **Step 1: Add surface-specific weather factors.** Keep asphalt as the current baseline; make kerbs close to asphalt with subtle roughness, gravel low-grip/high-drag, and grass low-grip/moderate-drag. Apply wetness on top of these base values.
- [x] **Step 2: Locate the four wheel contacts.** Derive front/rear and left/right contact points from kart position and angle using fixed chassis dimensions; classify each with `track.nearest()` and `track.surfaces.classify()`.
- [x] **Step 3: Integrate wheel responses.** Combine the four surface factors into steering/grip/braking and retain the existing kart state fields, lap invalidation threshold and particle/audio outputs.
- [x] **Step 4: Keep the hot path bounded.** Reuse small fixed arrays or scalar locals; do not allocate per-step collections or Three.js vectors.

### Task 4: Resolve impacts against visible track barriers

**Files:**
- Modify: `src/drive.js`
- Consume: `track.surfaces.barrierAt()` from Task 1

**Interfaces:**
- Add a local collision resolver in `drive.js` that consumes the current kart pose/velocity and returns whether a contact occurred plus the updated pose/velocity.
- The resolver checks the four oriented chassis corners against the interpolated barrier offset and uses the barrier normal for response.

- [x] **Step 1: Replace the early teleport bounce.** Use corner penetration against the nearest physical barrier rather than resetting the whole kart to its previous position at `width / 2 + 5.4`.
- [x] **Step 2: Resolve normal and tangential motion.** Push the kart out by the penetration depth, remove/reverse inward normal velocity with a modest restitution, damp tangential speed, and add a bounded yaw impulse based on the contact corner.
- [x] **Step 3: Retain last-resort recovery.** Keep a separate extreme-escape recovery only beyond the run-off and barrier descriptors; it must not trigger during normal barrier contact.
- [x] **Step 4: Preserve public driving behavior.** Keep `kart.speed`, tire spin, effects, and the `offTrack` return consistent with the existing caller.

### Task 5: Review the integration

**Files:**
- Review: `src/track.js`, `src/track-surfaces.js`, `src/world.js`, `src/conditions.js`, `src/tire-feedback.js`, `src/drive.js`

- [x] **Step 1: Check spec coverage in the diff.** Ensure each circuit uses the shared field, all four requested zones affect feedback/handling, and visible barriers are the collision source.
- [x] **Step 2: Check scope boundaries.** Ensure route geometry, checkpoints, timing, records, conditions, and camera behavior have no unintended edits.
- [x] **Step 3: Report unverified behavior plainly.** Automated tests, build commands, and browser verification are excluded from this execution unless the user requests them.

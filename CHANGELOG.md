# Changelog

All notable changes to SenangStart XR are documented here. The project follows
[Semantic Versioning](https://semver.org/).

## 2.2.1

Backward compatible: existing scenes keep working unchanged.

### Fixed

- **Flex-container panels are no longer painted over by scene geometry.**
  Solid panels (`opacity="1"`) rendered first without writing depth, so a
  floor, wall or model behind a panel drew over it and its widgets appeared
  to overflow a cut-off panel. Solid panels now write depth; see-through
  (`opacity` < 1) and hidden (`opacity="0"`) panels are unchanged.

### Docs

- New **Playground** page (English and Malay): six editable SenangStart XR
  examples with a live preview, powered by
  [SenangWebs One](https://github.com/a-hakim/senangwebs-one).

## 2.2.0

Backward compatible: existing scenes keep working unchanged.

### Added

- **`<a-sxr-checkbox>`**: a labelled checkbox with `checked`, `indeterminate`
  (`aria-checked="mixed"`), `disabled`, `change` events and keyboard support.
- **Slider dragging.** Press on a slider (`a-sxr-slider`, `a-sxr-vertical-slider`)
  and drag; the value follows the cursor or controller ray every frame, keeps
  tracking past the track ends (clamped), and commits on release. Works with the
  mouse cursor, `laser-controls` and gaze cursors.
- **Slider ranges.** `min`, `max` and `step` map the 0–1 `percent` onto your own
  units and snap pointer, drag and keyboard input. Arrow keys move one `step`.
  New `getValue()` / `setValue(value)` component methods.
- **Standard events.** Widgets emit `change` (and sliders also `input`) for user
  interaction, with useful `detail`:
  toggle `{checked, value}`, radio `{checked, value, group}`, toggle-mode buttons
  `{toggleState}`, sliders `{percent, value, source}`. Programmatic property
  changes stay silent, like native form controls.
- **`disabled` on every interactive widget** (buttons, icon buttons, toggles, text inputs,
  radios, sliders). Disabled widgets ignore pointer, keyboard, shortcut and drag
  input, render dimmed, and set `aria-disabled`; re-enabling restores the exact
  original materials. Toggles and radios keep `active="false"` as well.
- **Flex wrapping:** `flex-wrap="wrap"` flows children onto new lines when the
  main axis is full (icon grids, tag lists); each line is justified and aligned
  on its own.
- **Flex layout:** `justify-content` accepts `spaceBetween`, `spaceAround` and
  `spaceEvenly` (or CSS kebab-case), and children with `visible="false"` take no
  space; showing or hiding a child relayouts its siblings.
- `<a-sxr-progress-bar>` primitive alias, matching the docs and the other
  hyphenated names (`<a-sxr-progressbar>` still works).
- `SXR.version`, plus helpers `SXR.isDisabled`, `SXR.applyDisabledVisuals`,
  `SXR.syncDisabledVisuals`, `SXR.resolveRangeValue`, `SXR.getCursorPlanePoint`
  and `SXR.findComponentElements`.

### Fixed

- **Text no longer stretches or squeezes.** Text and icon canvases were sized
  by rounding width and height up to powers of two independently, so the
  canvas proportions rarely matched the plane they cover and glyphs were
  distorted by a different amount for each label size. Canvases now keep the
  plane's exact proportions (one pixels-per-metre scale for both axes), and text
  renders at 256 px per metre (was 128) so it stays sharp.
- The vertical slider's value label showed a stuck "0.0" unless an
  `output-function` was set; it now shows the current range value by default.
- Dimming a disabled widget no longer makes alpha-tested surfaces (such as the
  vertical slider's track plate) disappear.
- Loading the bundle twice (e.g. a CDN tag plus a bundler import) no longer
  breaks the page with "component already registered"; the duplicate is
  skipped with a console warning.
- Radio groups now work with `<a-sxr-radio>` primitives and across different
  parent entities. Primitives do not reflect `sxr-radio` as a DOM attribute, so
  the previous `[sxr-radio]` sibling lookup never found them.
- The horizontal slider wrote clicks straight into its data without going
  through `setAttribute`, so a later `setAttribute('percent', …)` back to the
  original value was ignored and the handle stayed where it was clicked.

### Quality

- **Live previews in the docs.** Every component page (English and Malay)
  embeds an interactive preview showing several configurations side by side,
  each captioned with the attributes it sets, with a readout of the events the
  widgets emit. `npm run check:previews` renders every preview in Chromium,
  drives real mouse clicks and a slider drag, and saves screenshots; CI runs it.
- **Rebuilt docs demo scenes** (Getting Started, Interaction, Layout, Slider,
  Button, Circle Timer). Their panels overlapped and content overflowed, a gaze
  cursor with fuse sat in the middle of the view, and the camera was unframed.
  They now use a shared `demo-kit.js` (mouse pointer, auto-framed camera), and
  `check:previews` fails if demo panels overlap or a widget leaves its panel.
- Real-browser integration checks grow from 73 to 94 (drag through a real
  raycaster, radio groups, disabled visuals, `space-between`, double loading).
- A new docs-drift test requires every primitive attribute to be documented;
  previously undocumented attributes (`onclick`/`onhover` on several widgets,
  cursor `fuse`/`fuse-timeout`, flex-container `width`/`height`/`margin`) now
  have rows in the reference. English and Malay docs both cover the new
  features.
- The packed-tarball consumer install (`check:package`) now runs for every
  A-Frame version in the CI matrix (1.7.0, 1.7.1, 1.8.0) via `SXR_AFRAME`.
- Lockfile: `npm audit fix` patches the `follow-redirects` advisories reached
  through `aframe` and `webpack-dev-server` (patch/minor transitive bumps only).

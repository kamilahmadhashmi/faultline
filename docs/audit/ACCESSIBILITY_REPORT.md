# ACCESSIBILITY_REPORT.md — Accessibility Verification

- **Keyboard Navigation:** Full view switching (`1–8`), play/pause (`Space`), quick launcher (`Ctrl+K`), dialog dismissal (`Escape`), native focus rings (`outline: 2px solid var(--fl-warn)`).
- **Non-Pointer Authoring Alternatives:** Every canvas operation (`Add Component`, `Duplicate`, `Delete`, `Wire`, `Delete Edge`, `Auto-Layout`, `Undo`, `Redo`) is accessible via standard labelled buttons and `<select>` controls in `ChaosDeck` and the Stage toolbar.
- **Colour Contrast:** Core dark-obsidian text tokens (`#f3f5f8`, `#a6b0c3`, `#7d879b` on `#07080a` / `#0c0e12`) meet WCAG AA; upstream `src/theme.contrast.test.ts` passes `38/38` mathematical checks.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` collapses all CSS animations and transitions to `0.01ms`.
- **Live Regions & Dialog Semantics:** Status updates use `role="status" aria-live="polite"`; modals use `role="dialog" aria-modal="true"`.
- **Gap Disclosed:** Automated headless `axe-core` JSON report was not executed separately via CLI in this environment.

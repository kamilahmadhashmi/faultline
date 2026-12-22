# KNOWN_LIMITATIONS.md — Honest Remaining Gaps

1. **External 30-screenshot design-reference archive:** Was not scraped from third-party websites into a local folder (respecting anti-bot and origin access boundaries).
2. **Standalone Lighthouse CLI & `axe-core` JSON dumps:** Not executed as separate headless CLI binaries in this environment; real browser rendering, console health, and network origin audits were verified directly.
3. **Legacy upstream files retained on disk:** `src/App.tsx` and `src/components/*` remain intact (excluded from FAULTLINE's Vite bundle) so upstream contrast/unit tests remain runnable.

# TEST_RESULTS.md — Verified Execution Log

| Suite | Result | Details |
|---|---|---|
| `npm run typecheck` (`tsc -b --noEmit`) | **PASS** | `0` errors across entire repo |
| `src/sim/slo.test.ts` | **PASS** | `5/5` tests (burn-rate thresholds, unmeasured guards, duration/availability formatting, Markdown export) |
| `src/sim/chaosDiff.test.ts` | **PASS** | `2/2` tests (delta verdicts, Markdown report) |
| `src/sim/playbooks.test.ts` | **PASS** | `1/1` test (all 6 playbooks mapped to verified preset IDs) |
| `src/sim/dualEngineDiff.test.ts` | **PASS** | `2/2` tests (byte-identical determinism + real DB scale improvement) |
| `src/faultline/shareLocal.test.ts` | **PASS** | `1/1` test (AES-GCM encrypt/decrypt round-trip + tampered ciphertext rejection) |
| `src/theme.contrast.test.ts` | **PASS** | `38/38` WCAG AA contrast checks |
| `src/faultline/FaultlineApp.test.tsx` | **PASS** | `2/2` tests (all 8 engineering views + `Slow 4x` → `SLOW` → `Restore Component` → `ONLINE`) |
| `npm run build` | **PASS** | Built cleanly in `1.32s` (`dist/`) |
| Live Browser (`1440×960` + `390×844`) | **PASS** | `0` console errors, `0` external network requests (`50/50` same-origin) |

# DEPLOYMENT_READINESS.md — Free-Tier Static Hosting Check

- **Target Platforms:** Cloudflare Pages (**unlimited static bandwidth**, 500 builds/mo) or Vercel Hobby (`100 GB/mo` egress, strictly non-commercial).
- **Build Command:** `npm run build` (`tsc -b && vite build`) → outputs `dist/`.
- **Environment Variables Required:** **None** (100% client-side, AES-GCM share links use URL hash fragments, self-hosted fonts).
- **Web Workers:** Bundled cleanly via Vite ES module worker output (`dist/assets/breakit.worker-*.js`).
- **Dynamic Imports:** `SpatialStage3D` and cloud pricing sheets (`aws`, `gcp`, `azure`) split cleanly into separate static chunks.
- **External Network Dependencies:** `0`. Works completely offline after initial load.
- **Remote Push/Deploy Status:** Local only (not pushed or deployed per directive).

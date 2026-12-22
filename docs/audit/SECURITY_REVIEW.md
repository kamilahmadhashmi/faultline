# SECURITY_REVIEW.md — FAULTLINE Threat Model & Controls

1. **Client-Side Encrypted Share Links (`src/faultline/shareLocal.ts`):** Uses Web Crypto `AES-GCM-128` with fresh random 96-bit IV per link; key and ciphertext reside strictly in the URL hash fragment (`#fl=...`), never sent in HTTP headers or server logs. Tampered ciphertext fails GCM authentication tag verification and returns `null`.
2. **Untrusted File Imports (`src/designFile.ts`):** Imported `.breakscale`/`.json` files run through strict schema validation (`parseDesignFile`) before touching engine state. Malformed or future-version files are rejected with actionable error messages.
3. **XSS Protection:** Zero `dangerouslySetInnerHTML` or raw `innerHTML` usage anywhere in `src/faultline/`. React escapes all dynamic node names, incident captions, and Markdown export inputs.
4. **Zero Hardcoded Secrets:** Pure browser static application with zero API keys, tokens, or external backend credentials.
5. **Safe Persistence (`src/faultline/storage.ts`):** All `localStorage` reads/writes are wrapped in `try/catch` to avoid crashes in private browsing or quota exhaustion.

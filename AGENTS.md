# AGENTS.md — ChatShelf Engineering Guide

ChatShelf is a **local-first, cross-LLM chat organizer** (Chrome Extension Manifest V3 + local dashboard) that indexes conversations from ChatGPT, Claude, and Gemini, batch-clusters them into 8–12 smart projects with tags and 1-line summaries, and enables instant `Ctrl+K` search and jump-back links.

---

## 1. Non-Negotiable Privacy & Security Rules

1. **Local-Only User Data**: All indexed conversations, projects, tags, and summaries live exclusively in browser-local storage (IndexedDB). There is **zero external backend server**.
2. **Never Send Full Chat Histories**: When calling an LLM for batch classification, send **only** minimal metadata (`id`, `platform`, `title`, and a truncated `snippet` capped at 280 chars). Never transmit full conversation transcripts or message bodies.
3. **Never Commit Real Exports or Secrets**: Never commit `.env` files, API keys, or real user chat exports (`conversations.json`, Google Takeout dumps, etc.). All test fixtures under `tests/fixtures/` must be 100% synthetic and sanitized.
4. **Preserve Jump-Back Integrity**: Always preserve `url` (for instant jump-back links) and `createdAt` (ISO-8601 UTC timestamp for ordering/recency) on every stored `ChatItem`.

---

## 2. Architecture Boundaries

```text
extension/          Manifest V3 shell (manifest.json, background worker, local dashboard HTML)
src/core/           Platform-agnostic domain models (ChatItem, ProjectCluster, BatchClassificationResult)
src/storage/        Local-only IndexedDB repository interfaces & implementations (no network I/O)
src/importers/      Decoupled chat export parsers & isolated per-platform adapters
  └── adapters/     One isolated file per platform (chatgpt.ts, claude.ts, gemini.ts, markdown.ts)
src/classifier/     Batch prompt builder, strict JSON Schema + runtime validator, pluggable BatchClassifier
tests/              Node built-in unit tests (node:test) + sanitized synthetic fixtures
```

### Isolation Rules
- **Platform Adapter Isolation**: Each LLM platform has its own adapter in `src/importers/adapters/`. Schema or UI changes in one platform (e.g., ChatGPT `mapping` tree vs. Claude `chat_messages`) must never leak into `src/core/`, `src/classifier/`, or other adapters.
- **Classifier Decoupling**: The classifier consumes `ChatItem[]` through a minimal `ClassificationInputItem` projection (`id`, `platform`, `title`, `snippet`) and communicates via the `BatchClassifier` interface. Always validate LLM/mock outputs against `validateBatchClassificationResult()` before writing to local storage.
- **Keep It Lean**: Avoid unnecessary frameworks, heavy dependencies, or slow UI-clicking automation loops.

---

## 3. Coding Conventions

- **TypeScript**: Strict mode (`"strict": true`, ESM). Prefer explicit types on public module boundaries.
- **Determinism & Fallbacks**: Importers must handle missing fields gracefully (deterministic fallback IDs, normalized jump-back URLs when constructible, valid ISO-8601 `createdAt`).
- **Tags**: Lowercase kebab-case (e.g., `chrome-extension`, `sql-tuning`), 1–4 tags per chat.
- **Summaries**: Concise single-line summaries (no newlines, <= 160 chars).

---

## 4. Verification Commands

Run these before committing or opening a PR:

```bash
npm test            # Run all unit tests via Node 22 native TS (node --test)
npm run typecheck   # Strict TypeScript check (tsc --noEmit; requires npm install)
```

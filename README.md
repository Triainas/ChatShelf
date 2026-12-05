# ChatShelf

**A calm, local-first cross-LLM chat organizer** for ChatGPT, Claude, Gemini, and Markdown notes.

👉 **Live Demo (runs 100% in your browser):** https://triainas.github.io/ChatShelf/

---

## Why ChatShelf?

If you switch between ChatGPT, Claude, and Gemini every day, your best ideas end up scattered across thousands of untitled threads. ChatShelf brings them into one quiet, fast, local workspace:

- **100% Local-First Privacy**: Everything is stored exclusively in your browser's **IndexedDB**. Zero ChatShelf backend server, zero accounts, zero tracking.
- **Zero-Wait Instant Import**: Don't want to wait hours for OpenAI or Google export emails? Use our transparent 10-line sidebar snippet to grab visible titles & real direct links in 5 seconds—or drop full `conversations.json` / Google Takeout `MyActivity.json` / Markdown exports anytime.
- **Smart Organization + Full Manual Control**: Offline whole-word sorting out of the box, optional **BYOK Smart AI Sort** (Gemini / OpenAI using *your own key* stored only in your browser—sending only titles and 280-char snippets, never full transcripts), plus custom projects, manual pinning (`★`), and protected edits.
- **Make Your Categories Useful**:
  - **Instant `Ctrl+K` Search** across all platforms.
  - **Library Insights & Subject Crossovers** (Bars, Donut/Pie, Monthly Timeline, and ranked cross-project themes).
  - **Use in Your LLM (`.md`)**: Export any project as a clean Markdown Knowledge Pack ready to upload into **ChatGPT Projects**, **Claude Projects**, **Gemini Gems**, or **Google NotebookLM**.

---

## Local Development

Requires **Node.js 22+**.

```bash
npm install
npm run dev          # Start local React + Vite dashboard at http://localhost:5173
npm test             # Run unit tests via Node 22 built-in test runner (node --test)
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm run build        # Build production static bundle into dist/
```

---

## Roadmap

- [x] Multi-platform isolated adapters (ChatGPT, Claude, Gemini Takeout, Markdown, Quick Capture)
- [x] Local-only IndexedDB dashboard with Light/Dark theme, `Ctrl+K`, Pinned chats, Insights & Crossovers
- [x] 1-click Project Pack (`.md`) export + BYOK multilingual AI clustering
- [ ] **V1.1**: Chrome Extension (Manifest V3) for 1-click automatic sidebar indexing and in-LLM folder overlay
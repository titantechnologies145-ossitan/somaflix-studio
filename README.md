# SomaFlix Studio

React + TypeScript + Vite scaffold for the SomaFlix author workspace.

This project is intentionally isolated from the lightweight public reader site. The first scaffold contains a mock-data Studio shell only; Supabase authentication, persistence, Tiptap extensions and export services are reserved for the next implementation step.

## Run locally

```bash
npm install
npm run dev
```

## Structure

- `src/components/` — binder, editor canvas, review sidebar, preview and top bar
- `src/mock/` — layout-only mock manuscript data
- `src/editor/` — future Tiptap/ProseMirror extensions
- `src/lib/` — future Supabase client and service adapters
- `src/themes/` — future CSS book-theme definitions
- `src/types/` — shared Studio domain types

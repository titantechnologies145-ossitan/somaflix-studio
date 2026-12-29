# SomaFlix Studio

React + TypeScript + Vite scaffold for the SomaFlix author workspace.

This project is intentionally isolated from the lightweight public reader site. It runs in localStorage mock mode by default and can opt into Supabase authentication and storage by setting the Vite environment variables below. The editor remains local until the cloud chapter-sync pass is implemented.

## Run locally

```bash
npm install
npm run dev
```

## Optional Supabase mode

Copy `.env.example` to `.env.local` and fill in the public Supabase project URL and anon key. When either value is missing, the Studio keeps using localStorage and does not show the sign-in gate.

The database and Storage foundation is documented in `supabase/schema.sql`. The Studio tables are prefixed (`studio_books`, `studio_chapters`, `studio_comments`) so they do not collide with the public reader's existing tables. The `studio-assets` bucket is private and expects objects under `<auth.uid()>/<filename>`.

## Structure

- `src/components/` — binder, editor canvas, review sidebar, preview and top bar
- `src/mock/` — layout-only mock manuscript data
- `src/editor/` — Tiptap/ProseMirror extensions and image lifecycle helpers
- `src/lib/` — Supabase client, local persistence and Storage adapters
- `supabase/schema.sql` — Studio tables, RLS policies and private asset bucket policies
- `src/themes/` — future CSS book-theme definitions
- `src/types/` — shared Studio domain types

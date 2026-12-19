# MemeCraft — Meme Template & Generator

A production-ready meme template library and in-browser meme generator built with **TanStack Start**, **PostgreSQL + Drizzle ORM**, **Better Auth (Drizzle adapter)**, and **Fabric.js**. Browse templates from Imgflip (synced into Postgres) or first-party uploads, customize text/images/stickers on a canvas, and download PNG/JPG. Anonymous use works; logging in enables favorites and saved editable projects. Branding is configurable via `VITE_APP_NAME` / `VITE_APP_TAGLINE`.

## Stack

- TanStack Start (SSR) + React 19 + TypeScript + TanStack Router (file-based)
- Tailwind CSS v4 + custom shadcn-style UI components (`src/components/ui`)
- PostgreSQL 16 via **Drizzle ORM** (`src/db/schema/*`, migrations in `drizzle/`) — no Prisma
- **Better Auth** (email/password, optional Google OAuth) with the official Drizzle adapter
- **Fabric.js** canvas editor (`src/components/editor/MemeEditor.tsx`), lazy-loaded on editor routes
- TanStack Query (infinite-scroll galleries, optimistic favorites), Zod validation, React Hook Form
- Cloudflare R2 (S3-compatible) storage with local-disk fallback; Sharp for server image processing
- Redis + BullMQ workers (trending rescoring, provider cache warming) with graceful fallbacks

## Quick start

```bash
pnpm install
cp .env.example .env        # set BETTER_AUTH_SECRET; DATABASE_URL points at port 5433
docker compose up -d        # PostgreSQL (5433) + Redis (6379)
pnpm db:migrate             # apply Drizzle migrations
pnpm db:seed                # categories + demo accounts + Imgflip template sync (~100 templates)
pnpm dev                    # http://localhost:3000
```

Demo accounts (seeded, local dev only): `admin@memecraft.local / Admin123!` (ADMIN), `alex@memecraft.local / Demo1234!` (USER).

## Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm preview` | Dev server / production build / preview |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm db:generate` | Generate a Drizzle migration from the schema |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:push` | Push schema directly (dev only) |
| `pnpm db:studio` | Drizzle Studio |
| `pnpm db:seed` | Seed categories/users and sync Imgflip templates (idempotent) |
| `pnpm worker` | BullMQ workers (trending, media, ingestion, cleanup) |

## Features

**Template library** — Imgflip templates synced server-side into Postgres (`template` table: source, sourceTemplateId, category, featured/active flags, real `usageCount` from editor opens, `template_view` rows for view analytics). Cached provider responses, graceful degradation when Imgflip is unreachable, heuristic category assignment on sync, admin curation (feature/archive/edit/delete, custom uploads).

**Gallery** — `/templates` with name search, category filter, sort (most used / trending by recent views / newest), infinite scrolling, skeletons, empty/error states. `/popular`, `/categories`, per-template landing pages (`/templates/$slug`) with breadcrumbs, stats, explainers and related templates. Homepage hero (prominent search + featured preview) with Trending / Popular / Recently Added / Classic / Animals / Reaction / Gaming / Movie sections.

**Editor (`/create/:slug`, `/create`)** — Fabric.js canvas:
- Three-panel layout: tools (Text / Images / Stickers / Templates / Background), canvas, properties
- Default TOP TEXT + BOTTOM TEXT (white Impact-style bold text, black outline, centered)
- Unlimited text boxes: edit inline (double-click) or in the panel, drag/resize/rotate, font family/size, fill + backdrop color, alignment, bold/italic, outline color/thickness, opacity, X/Y/rotation
- Upload your own images (validated JPG/PNG/WebP/GIF, ≤15 MB; persisted to object storage when logged in), emoji stickers, switch template background live (objects rescale), canvas background color
- Zoom in/out/fit, undo/redo (snapshot history), reset, delete, duplicate, bring forward/send backward, layer ordering
- Keyboard shortcuts: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+D, Delete — suppressed while typing in form fields

**Export & projects** — PNG/JPG download at 1×/2×/3× (fonts awaited before export, white matte for JPG), copy-image-to-clipboard. Logged-in users can **Save project**: the rendered PNG goes to object storage and the serialized Fabric JSON + template reference is stored in `generated_meme`, so projects reopen editable from **My Memes** (`/my-memes`). **Favorites** (`/favorites`) with a duplicate-safe unique constraint.

**Admin** (`/admin`, MODERATOR+ enforced server-side): dashboard totals, template CRUD + image upload + feature/archive, category management, Imgflip sync + source/rights policy, usage analytics (14-day views/generated/templates series, top templates, category breakdowns), user management, platform settings. Administrative actions write audit logs.

**SEO** — SSR with unique titles/meta/OG/Twitter cards, JSON-LD on template pages, canonical URLs, dynamic `sitemap.xml` (active templates only), `robots.txt`, `noindex` on editor/account/admin pages.

## Architecture

```
src/
  routes/          pages (home, templates gallery/landing, editor, popular, categories,
                   favorites, my-memes, auth, settings, admin/*) + api/ server routes
  components/      ui/ layout/ templates/ editor/ auth/
  features/        TanStack server functions: templates, projects, users, admin, providers
  lib/
    server/        Drizzle-backed implementations (templates, projects, users, admin, search…)
    providers/     Imgflip (+ GIPHY legacy) adapters — cached, fail-soft, server-side only
    storage/       R2/local storage abstraction + Sharp media pipeline (magic-byte validation)
    auth/          Better Auth server + client
  db/
    schema/        auth.ts (Better Auth core), templates.ts, favorites.ts,
                   generated-memes.ts, template-views.ts, categories.ts, …
    seed.ts        categories + demo users + Imgflip sync
workers/           BullMQ workers (trending/media/ingestion/cleanup)
drizzle/           generated migrations
```

Notes: roles are `USER < MODERATOR < ADMIN`, enforced in server functions (sessions re-read from DB). Editor export happens client-side with Fabric; Sharp is only used server-side for uploaded stills. Template images keep their source attribution on landing pages — review Imgflip's current terms before any commercial redistribution.

## Environment

See `.env.example`: `DATABASE_URL`, `BETTER_AUTH_SECRET`/`BETTER_AUTH_URL`, `IMGFLIP_API_BASE_URL`, optional `REDIS_URL`, optional R2 (`R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`), Google OAuth (`GOOGLE_CLIENT_ID/SECRET`), `REQUIRE_POST_MODERATION` (legacy social tables). Password-reset emails currently log the reset URL server-side in `src/lib/auth/auth.server.ts` — wire a mailer there for production.

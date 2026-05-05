# Repository Guidelines

## Project Structure & Module Organization

This repository is a full-stack TypeScript web game lobby. `backend/` contains the Express API, Socket.IO gateway, SQLite/Drizzle persistence, and game engines. Key backend paths are `src/server.ts`, `src/db/`, `src/store/`, and `src/modules/` (`auth`, `room`, `match`, `stats`, `game-core`). `frontend/` contains the React/Vite app, with pages in `src/features/`, shared UI in `src/components/` and `src/shared/`, API helpers in `src/api/`, and socket setup in `src/socket/`. Drizzle migrations live in `backend/drizzle/`. Docker files are at the repo root and per app.

## Build, Test, and Development Commands

Backend:

```powershell
cd backend
npm install
npm run db:migrate   # apply SQLite migrations
npm run dev          # start API + Socket.IO on port 4100
npm run build        # TypeScript compile
```

Frontend:

```powershell
cd frontend
npm install
npm run dev          # start Vite dev server
npm run build        # type-check and build static assets
```

Docker:

```powershell
docker compose up --build
```

This runs backend on `4100` and frontend on `5173`.

## Coding Style & Naming Conventions

Use TypeScript with strict typing. Prefer small modules and explicit domain types from `backend/src/domain/types.ts` and `frontend/src/types/`. Use 2-space indentation in JSON and existing TS style with double quotes and semicolons. React components use PascalCase; functions, variables, and files use descriptive kebab-case or camelCase following nearby code. Keep comments rare and useful.

## Testing Guidelines

No automated test framework is currently configured. Before submitting changes, run at minimum:

```powershell
cd backend; npm run build
cd ../frontend; npm run build
```

For gameplay changes, manually verify login, room creation, bot filling, start game, rematch, and persistence after backend restart. Add future tests near the affected module, using `*.test.ts` naming.

## Commit & Pull Request Guidelines

Recent commits use concise, imperative summaries, often in Chinese, with detailed bullet bodies for larger changes, for example `修复斗地主牌桌适配与轮次提示`. Include what changed and how it was verified. PRs should describe user-visible behavior, database or migration impact, commands run, and screenshots/GIFs for UI changes.

## Security & Configuration Tips

Do not commit `.env` files or SQLite data. Local DB files are ignored under `backend/data/`. `DATABASE_URL` defaults to SQLite; Docker uses `file:/app/data/app.sqlite`. Current password hashing is development-grade SHA-256, so do not treat this as production authentication without hardening.
## Planning Notes

When working in Plan Mode, save the final generated plan as a Markdown file under `.codex/Plans/`. Name the file `***.md`, where `***` is a concise summary of the plan's main topic.

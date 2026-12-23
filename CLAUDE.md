# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

## Project Overview

This is a Cards Against Humanity-style multiplayer game built with:

- TanStack Router and TanStack Start
- React 19
- Convex for database, realtime queries, mutations, and actions
- Tailwind CSS and DaisyUI
- Vitest and Playwright
- Vite and Nitro

## Development Commands

```bash
npm install
npm run convex:dev
npm run convex:seed
npm run dev
npm run build
npm run test
```

Convex requires `VITE_CONVEX_URL`. AI bots also need `AI_JUDGE_ENABLED=true` and `OPENAI_API_KEY`, set on the Convex deployment with `npx convex env set`.

## Architecture

### Convex Backend

- `convex/schema.ts` - tables. Decks live in `decks`, not on `games`, so listing games stays cheap.
- `convex/game.ts` - public queries and mutations. Checks who is asking, then calls `rounds.ts`.
- `convex/rounds.ts` - every round transition, shared by people and bots.
- `convex/bots.ts` - scheduled bot turns, plus optional AI actions.
- `convex/botProfiles.ts`, `convex/rosterBots.ts` - bot personas, stats, and memories.
- `convex/stats.ts` - home page leaderboards.
- `convex/seed.ts` - card imports. Internal, so run them with `npx convex run`.

### Rules that must hold

- **Identity is a token.** Each browser keeps a private `cah_token` in localStorage (`useSession`). Mutations take the token, never a player id, because player ids are visible to everyone. Never return `token` from a query.
- **Hidden means not sent.** `getRoundPage` returns `cards: null` for face-down answers and `author: null` until there's a winner. The judge picks a submission id, not a player.
- **Bots run on the server.** `startNextRound` and `wakeBotJudge` schedule them. Never drive a bot from the client. Every AI turn schedules a free fallback too.
- **A round must always be able to finish.** Leaving goes through `removePlayer`, which passes on hosting and judging. Any player can act as host while the host is offline (`requireHost`, mirrored in `usePresence`).
- Errors meant for players are `ConvexError`; `useRun` shows them.

### Routing

- `index.tsx` - Home, join by code, leaderboards
- `new-game.tsx` - Create game
- `game.$slug.tsx` - Join form and lobby
- `game_.$slug.round_.$roundNumber.tsx` - Round play
- `game_.$slug.game-over.tsx` - Final scores

The `game_` prefix stops a page nesting inside the lobby, which has no `<Outlet />`.

### Domain Logic

`src/domain/` holds pure rules (`rules.ts`, `roundPhase.ts`, `deck.ts`, `botStrategy.ts`). Convex imports them with relative paths, so files there must not use the `@/` alias.

### Design

Only cards are black and white. The table is pink (`bg-table`), or yellow (`bg-judge`) when you're the judge. Red (`bg-sticker`) is for winners and errors.

## Notes

- Path alias `@/*` maps to `src/*`.
- UI types in `src/types/db.ts` are derived from the Convex queries.
- Backend tests are in `convex/game.test.ts` and use `convex-test`.
- Convex generated files are ignored by Biome; regenerate them with the Convex CLI.

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

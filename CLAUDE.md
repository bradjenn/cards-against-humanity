# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

## Project Overview

This is a Cards Against Humanity-style multiplayer game built with:

- TanStack Router (static single-page app, no server rendering)
- React 19
- Convex for database, realtime queries, mutations, and actions
- Tailwind CSS and DaisyUI
- Motion for gestures and animation
- Vitest and Playwright
- Vite

## Development Commands

```bash
npm install
npm run convex:dev
npm run convex:seed
npm run dev
npm run build
npm run test
```

Convex requires `VITE_CONVEX_URL`. AI bots also need `AI_JUDGE_ENABLED=true`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN`, set on the Convex deployment with `npx convex env set`.

## Architecture

### Convex Backend

- `convex/schema.ts` - tables. Decks live in `decks`, not on `games`, so listing games stays cheap.
- `convex/game.ts` - public queries and mutations. Checks who is asking, then calls `rounds.ts`.
- `convex/rounds.ts` - every round transition, shared by people and bots.
- `convex/bots.ts` - scheduled bot turns, plus optional AI actions.
- `convex/botProfiles.ts`, `convex/rosterBots.ts` - bot personas, stats, and memories.
- `convex/seats.ts` - turns a token into a player.
- `convex/call.ts` - who is in the video call, and the messages that connect them.
- `convex/stats.ts` - the stats page.
- `convex/seed.ts` - card imports. Internal, so run them with `npx convex run`.

### Rules that must hold

- **Identity is a token.** Each browser keeps a private `cah_token` in localStorage (`useSession`). Mutations take the token, never a player id, because player ids are visible to everyone. Never return `token` from a query.
- **Hidden means not sent.** `getRoundPage` returns `cards: null` for face-down answers and `author: null` until there's a winner. While people are still playing it returns only your own answers.
- **An answer isn't a player.** Someone who gambles has two answers in a round. Winners and votes are submission ids.
- **Cards and points are conserved.** Whatever voids a round or removes a player must put Rando's cards back in the deck and return gambled points.
- **Bots run on the server.** `startNextRound` and `wakeBots` schedule them. Never drive a bot from the client. Every AI turn schedules a free fallback too, and `claimAiCall` caps spending per game and per day.
- **Bots learn only from people.** `cardStats.taste` counts rounds a person decided. Counting bot verdicts would have them learn their own taste.
- **A round must always be able to finish.** Leaving goes through `removePlayer`, which passes on hosting and judging. `rounds.judgeId` is null when God Is Dead and the table votes. Rando is a player with no hand: never wait for him. Any player can act as host while the host is offline (`requireHost`, mirrored in `usePresence`).
- **The video call lives outside the routes.** `VideoCall` is in `__root.tsx`, so changing page or round never drops anyone. Browsers connect directly (`useCall`); Convex only passes on the connection details, which contain IP addresses, so `getCall` returns only those addressed to you.
- Errors meant for players are `ConvexError`; `useRun` shows them.

### Routing

- `index.tsx` - Home, join by code
- `stats.tsx` - Leaderboards
- `new-game.tsx` - Create game
- `game.$slug.tsx` - Join form and lobby
- `game_.$slug.round_.$roundNumber.tsx` - Round play
- `game_.$slug.game-over.tsx` - Final scores

The `game_` prefix stops a page nesting inside the lobby, which has no `<Outlet />`.

### Domain Logic

`src/domain/` holds pure rules (`rules.ts` with the house rules list, `roundPhase.ts`, `deck.ts`, `botStrategy.ts`). Convex imports them with relative paths, so files there must not use the `@/` alias.

### Design

Black and white only. The screen is the black card, white is for cards and the one button to press next. The words are official: Card Czar, not judge.

- Light mode is the reverse, without greys: boxes, fields and secondary buttons get a 2px black outline, as on cardsagainsthumanity.com. It swaps `--color-white` and `--color-black` in `styles.css`, so `bg-white` paints black there. Only `.card-face` swaps back: cards stay white, with a black edge. Use those, `surface`, `muted` and `line`, never hex values. `ModeButton` is on every screen.
- `Fan` is every group of cards: your hand, the Czar's pile, voting, results. One motion value (`progress`) drives all card positions; don't put per-frame state in React.
- Every swipe also works as a tap, a button and a key.
- From 720px wide the fan holds still and the pointer moves along it instead. Only your own hand follows a hovering mouse; elsewhere that would change your pick on the way to the button.
- The desktop layout is the same markup with `lg:` classes. Say "click" there and "swipe" on touch (`isTouch`).
- `Sheet` is every dialog.
- Check card changes in WebKit, not only Chrome. Safari ignored `backface-visibility` here and showed every card mirrored.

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

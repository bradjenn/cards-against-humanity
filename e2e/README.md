# E2E tests

Playwright drives several browsers through real games against a running Convex
deployment.

```bash
npx playwright install chromium   # once
npm run convex:dev                # in another terminal
npm run convex:seed               # once, so there is a pack to play with
npm run test:e2e
```

The tests create real games. To keep them out of your dev deployment, use a
local one in a separate checkout: `CONVEX_AGENT_MODE=anonymous npx convex dev`.

- `create-game.spec.ts` - setting up a game
- `join-game.spec.ts` - lobby, codes, removing players, joining late
- `game-flow.spec.ts` - full games: between people, gambling, voting, and one person swiping against bots
- `video-call.spec.ts` - people with fake cameras seeing each other, from lobby to rematch

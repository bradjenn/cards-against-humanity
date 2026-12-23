# Cards Against Humanity

The party game for horrible people, for a room full of people who left the box at home. Your phone is your hand of cards. The Card Czar reads out loud.

## Features

- **A hand you can hold** - thumb through your cards, swipe one up to play it, swipe up the winner
- **Together or apart** - play in one room, or pick a video call and keep everyone's faces above the cards
- **The real rules** - the Card Czar, Pick 2s, gambling your points, and whoever pooped last goes first
- **House rules** - Happy Ending, Never Have I Ever, Rebooting the Universe, Packing Heat, Rando Cardrissian and God Is Dead
- **Play again** - one tap brings the same table into a new game
- **Join by link or code** - including halfway through a game
- **Anonymous answers** - authors stay on the server until a winner is picked
- **Bots** - fill empty seats with roster bots, or invent your own. They play and judge on the server, for free. AI is optional
- **200+ card packs** - official ones first, repeats removed
- **Pick a length** - first to 5, 7 or 10, or play until the host stops
- **Nobody gets stuck** - online status, removing idle players, and hosting passes on if the host disappears
- **Feels like an app** - add it to your home screen for full screen, with the screen kept on during games
- **Leaderboards** - funniest people, bots and cards

## Tech Stack

- **App**: React 19, built by [Vite](https://vite.dev) into static files
- **Gestures and animation**: [Motion](https://motion.dev)
- **Routing**: [TanStack Router](https://tanstack.com/router) (file-based)
- **Database & Realtime**: [Convex](https://www.convex.dev)
- **Styling**: [Tailwind CSS](https://tailwindcss.com) + [DaisyUI](https://daisyui.com)
- **Testing**: [Vitest](https://vitest.dev) + [Playwright](https://playwright.dev)

## Getting Started

### Prerequisites

- Node.js 22.12+
- npm
- A Convex project

### Environment Setup

`npm run convex:dev` writes `VITE_CONVEX_URL` to `.env.local` for you.

AI bots are optional and run on Convex, so their settings live there:

```bash
npx convex env set AI_JUDGE_ENABLED true
npx convex env set CLOUDFLARE_ACCOUNT_ID your_account_id
npx convex env set CLOUDFLARE_AI_TOKEN your_token   # Workers AI, Read and Edit
npx convex env set AI_DAILY_LIMIT 300   # optional, calls a day across all games
```

They use Gemma on Cloudflare Workers AI. 300 calls a day stays inside its free
allowance. A higher limit can cost money on a paid Cloudflare plan.

Video calls go straight from browser to browser and need no setup, but some
networks (mobile data, offices) block that. A relay gets those people through.
Create a TURN key in Cloudflare under Realtime, then:

```bash
npx convex env set TURN_KEY_ID your_key_id
npx convex env set TURN_KEY_API_TOKEN your_key_secret
```

### Installation

```bash
# Install dependencies
npm install

# Start development server (runs on http://localhost:3000)
npm run dev
```

### Convex Setup

Start Convex once to create or connect a deployment, then seed the starter card pack:

```bash
npm run convex:dev
npm run convex:seed
npm run convex:import-cards
```

Convex will generate the canonical files in `convex/_generated`. The checked-in
stubs are only there so the app can build before a deployment is configured.

Imported your cards before official packs were marked? Run
`npm run convex:mark-official` once instead of importing everything again.

The full card import reads `convex/data/cah-cards-full.json`. The card data was
originally credited to Chris Hallberg's JSON Against Humanity project. See
[License](#license).

## Development

```bash
# Start dev server
npm run dev

# Run unit tests
npm run test

# Run E2E tests
npm run test:e2e

# Run E2E tests with UI
npm run test:e2e:ui

# Build for production
npm run build

# Preview production build
npm run preview
```

### Hosting

`npm run deploy` pushes the backend to your Convex production deployment and
the site to Cloudflare. A new production database has no cards, so fill it once
with `npm run convex:import-cards -- --prod`. AI and relay settings are separate there
too: add `--prod` to the `convex env set` commands above.

To host it elsewhere, `npm run build` writes static files to `dist/`. Any static host works, as long
as it serves `index.html` for paths it doesn't know (a "single-page app"
rewrite). Set `VITE_CONVEX_URL` when building. To play full screen on an
iPhone, open the site in Safari and choose Share, then Add to Home Screen.

## How to Play

1. **Create a game** - enter your name, say if you're in one room or on a video call, and choose a length and card packs
2. **Share the link or code** - you need 3 players, and bots count
3. **Each round**
   - The Card Czar reads the black card out loud
   - Everyone else swipes up a white card and hands it over
   - The Czar turns the answers over one by one, reads them out, and swipes up the funniest
   - The winner gets a point and the next player is Card Czar
4. **Finish on the haiku** once someone reaches the target, or whenever the host calls it from the menu

Have a point? On a Pick 1 you can bet it to play a second card. Win with either
and you keep your point. Lose, and the winner takes it.

## Project Structure

```
convex/
├── game.ts         # Public queries and mutations
├── rounds.ts       # Round transitions shared by people and bots
├── bots.ts         # Scheduled bot turns and the optional AI calls
├── call.ts         # Who's in the video call, and how they connect
├── stats.ts        # Stats page
└── seed.ts         # Card imports (internal, run through the Convex CLI)
src/
├── components/     # Fan, Card, Sheet, plus lobby (game/) and round (round/) UI
├── domain/         # Pure rules, used by both the UI and Convex
├── hooks/          # Session, presence, and running mutations
└── routes/         # File-based routes (pages)
```

## License

An unofficial, non-commercial fan project. It isn't made or endorsed by Cards
Against Humanity.

The card text is by [Cards Against Humanity](https://cardsagainsthumanity.com),
under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/):
credit them, don't make money from it, and share changes under the same licence.
That licence covers the writing. The name, logo and slogan are theirs, so a
public version of this app should go by another name. Fan-made packs belong to
their authors.

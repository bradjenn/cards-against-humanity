# Cards Against Humanity

A real-time multiplayer web version of the party game for horrible people. Play with friends online - no physical cards required.

## Features

- **Real-time multiplayer** - 3+ players, each on their own device
- **Join by link or code** - including halfway through a game
- **Anonymous answers** - authors stay on the server until a winner is picked
- **Bots** - fill empty seats with roster bots, or invent your own. They play and judge on the server, for free. AI is optional
- **200+ card packs** - searchable when you set up a game
- **Pick a length** - first to 5, 7 or 10, or play until the host stops
- **Nobody gets stuck** - online status, removing idle players, and hosting passes on if the host disappears
- **Feels like an app** - add it to your home screen for full screen, with the screen kept on during games
- **Leaderboards** - funniest people, bots and cards

## Tech Stack

- **Framework**: [TanStack Start](https://tanstack.com/start) (React 19 + SSR)
- **Routing**: [TanStack Router](https://tanstack.com/router) (file-based)
- **Database & Realtime**: [Convex](https://www.convex.dev)
- **Styling**: [Tailwind CSS](https://tailwindcss.com) + [DaisyUI](https://daisyui.com)
- **Testing**: [Vitest](https://vitest.dev) + [Playwright](https://playwright.dev)
- **Server**: [Nitro](https://nitro.unjs.io)

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- A Convex project

### Environment Setup

`npm run convex:dev` writes `VITE_CONVEX_URL` to `.env.local` for you.

AI bots are optional and run on Convex, so their settings live there:

```bash
npx convex env set AI_JUDGE_ENABLED true
npx convex env set OPENAI_API_KEY your_openai_api_key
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

The full card import reads `convex/data/cah-cards-full.json`. The card data was
originally credited to Chris Hallberg's JSON Against Humanity project and is
subject to the applicable Creative Commons/non-commercial licenses of the
source decks.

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

## How to Play

1. **Create a game** - enter your name, choose a length and card packs
2. **Share the link or code** - you need 3 players, and bots count
3. **Each round**
   - Everyone but the judge plays white cards to fill the black card
   - The judge turns the answers over one by one and picks the funniest
   - The winner gets a point and the next player judges
4. **First to the target wins**, or the host ends the game from the menu

## Project Structure

```
convex/
├── game.ts         # Public queries and mutations
├── rounds.ts       # Round transitions shared by people and bots
├── bots.ts         # Scheduled bot turns and the optional AI calls
├── stats.ts        # Home page leaderboards
└── seed.ts         # Card imports (internal, run through the Convex CLI)
src/
├── components/     # Cards, lobby (game/) and round (round/) UI
├── domain/         # Pure rules, used by both the UI and Convex
├── hooks/          # Session, presence, and running mutations
└── routes/         # File-based routes (pages)
```

## License

This project is for personal/educational use. Cards Against Humanity is a trademark of Cards Against Humanity LLC.

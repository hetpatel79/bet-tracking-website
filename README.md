# BetVault

A betting portfolio tracker. Record matches and bets, group them by tournament or tour, and see profit, loss and win rate at a glance. It works well on a phone.

Live site: https://bet-tracking-website.netlify.app/

## Features

- **Home:** profit/loss and win rate with tournament and date filters, wallet balance, and quick actions.
- **Tournaments and tours:** save each one with its teams and short names. Open one to see only its matches, with filters, sorting, and a team summary (backed vs against).
- **Entries:** manual profit/loss entries (team, profit or loss, amount, date) with one remark, optional match details (odds before the match, toss, bat or bowl, match winner) and learning notes. Paper trading was removed from the screens; older paper entries still display and can be edited.
- **Trading calculator:** works out stakes and exit odds for hedging, and shares the result as an image.
- **Downloads:** export any tournament's matches as CSV, Excel or PDF, for chosen dates, team and matches.
- **Wallet:** deposits, withdrawals, and funds locked in pending bets.

## Tech stack

| Part | Tools |
| --- | --- |
| Frontend | React 19, Vite, lucide-react (hosted on Netlify) |
| Backend | Node.js, Express, JWT, bcryptjs (hosted on Render) |
| Database | PostgreSQL with Prisma |

## Project structure

```
src/
  BetVault.jsx          App shell and Home dashboard
  AuthPage.jsx          Log in and sign up
  Matches.jsx           Stats cards and match cards
  OngoingMatches.jsx    Add Match form, ongoing matches and entering a result
  ImageMatches.jsx      Add matches from a schedule picture; adds several matches at once
  TradingCalculator.jsx Calculator and result sharing
  WalletModal.jsx       Deposit and withdraw
  Series.jsx            Tournaments and tours: forms, list, matches page, downloads
  seriesData.js         Tournament and team rules, sample data
  matchData.js          Match grouping and formatting helpers
  exportMatches.js      CSV, Excel and PDF files
  shareImage.js         Result image
  tradingMath.js        Calculator maths and input limits
  ui.jsx                Shared styles and small components
  api.js                Calls to the backend
routes/                 auth, users, bets, series
middleware/auth.js      JWT check
prisma/schema.prisma    Database models
server.js               Express app
```

## Running locally

```bash
npm install
cp .env.example .env        # set DATABASE_URL and JWT_SECRET
npx prisma db push
npm run dev                 # backend on PORT (default 4000)
npm run web                 # frontend with Vite
```

Open the site with `?sample` at the end of the address to see made-up tournaments and matches. Nothing is saved or sent in that mode.

## Settings (backend)

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used to sign logins (logins last 90 days) |
| `PORT` | Port for the server |
| `GEMINI_API_KEY` | Optional. Free key from Google AI Studio. Turns on "Add Matches from Image"; without it that button says reading pictures is not set up. |
| `GEMINI_MODEL` | Optional. Tried first for reading pictures. If it is missing, gone or out of free quota, the server asks Google which models the key can use and tries the next one. |
| `GROQ_API_KEY` also reads tournament pictures (points table, squads) when Gemini cannot. |
| `GROQ_API_KEY` | Optional backup picture reader (free Groq key). Used straight away when Gemini fails or finds nothing in a picture. |
| `GROQ_VISION_MODEL` | Optional. Groq model tried first. If it is gone, the default and the vision models Groq lists are tried. |
| `GEMINI_SEARCH_MODEL` | Optional. Tried first for web search. Models up to 2.5 are tried before newer ones, because free Google Search is on those. |
| `TAVILY_API_KEY` | Optional. Free key from tavily.com (1,000 searches a month, no card). Used for "Find matches online" and for filling missing match details when Google Search is not free on the Gemini key. Gemini then only reads the results. |
| `RESET_ALL_DATA` | Optional. Any text. On the next start, deletes every account and all data once. The text is remembered, so leaving it set does nothing later. |

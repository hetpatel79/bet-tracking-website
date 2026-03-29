# BetVault Backend

Backend API for BetVault betting portfolio tracker app.

## Setup

1. Install dependencies: `npm install`
2. Start server: `npm start` (production) or `npm run dev` (development with nodemon)

Server runs on http://localhost:4000

## API Endpoints

### Auth
- POST /api/auth/login
- POST /api/auth/signup

### Users
- GET /api/users/me (requires auth)

### Bets
- GET /api/bets (requires auth, optional query: sport, result, dateFrom, dateTo)
- POST /api/bets (requires auth)
- PUT /api/bets/:betId (requires auth)
- DELETE /api/bets/:betId (requires auth)
- GET /api/bets/stats (requires auth)

## Tech Stack
- Node.js + Express
- JWT for auth
- bcryptjs for password hashing
- In-memory DB (for demo)
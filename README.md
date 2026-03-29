This is already **very strong**, just needs a few **professional-level upgrades + Neon mention + polishing**. I’ll give you a **final upgraded README** (ready to paste) 👇

---

# 🎯 BetVault

### Advanced Betting Portfolio Tracker

A full-stack web application to **track, analyze, and manage betting performance** with a modern UI, secure backend, and cloud database.

🌐 **Live Demo:**
[https://69c940ded24c920008fadda3--bet-tracking-website.netlify.app/](https://69c940ded24c920008fadda3--bet-tracking-website.netlify.app/)

---

## 🚀 Overview

BetVault enables users to systematically manage betting activity with:

* Multi-bet tracking per match
* Real-time profit/loss calculation
* Wallet balance management
* Advanced filtering, sorting, and analytics

Built using a **production-ready architecture with PostgreSQL, Prisma ORM, and cloud deployment**.

---

## 🏗️ Tech Stack

### 💻 Frontend

* React (Vite)
* JavaScript (ES6+)
* Custom UI (inline styling)
* Lucide Icons

### ⚙️ Backend

* Node.js
* Express.js
* JWT Authentication
* bcryptjs (password hashing)

### 🗄️ Database

* PostgreSQL *(hosted on Neon)*
* Prisma ORM

---

## 🧠 System Architecture

```
Frontend (Netlify)
        ↓
Backend API (Render)
        ↓
Neon PostgreSQL (Cloud Database)
```

---

## 🗄️ Database Design (Prisma)

### 👤 User

* Unique username & email
* Hashed password storage
* Wallet balance tracking
* One-to-many relation with bets

### 🎲 Bet

* Linked to user via foreign key
* Stores:

  * Sport, tournament, match details
  * Bet type (Back / Lay)
  * Odds, stake
  * Result (Win/Loss/Pending/Void)
  * Profit/Loss
  * Remarks & learning notes

### 🔗 Relationship

```
User (1) ──── (Many) Bet
```

---

## ✨ Core Features

### 🔐 Authentication

* Secure Signup & Login
* JWT-based route protection

---

### 🎲 Bet Management

* Add multiple bets per match
* Update or delete bets
* Support for Back / Lay betting

---

### 📊 Profit & Loss Logic

```js
Profit = (odds - 1) * stake
Loss = -stake
```

---

### 📈 Analytics Dashboard

* Total Profit/Loss
* Win Rate
* ROI Calculation
* Total Stake tracking

---

### 🔍 Advanced Filtering & Sorting

Filter bets by:

* Sport
* Tournament
* Result (Win/Loss/Pending/Void)
* Date range
* Odds range
* Stake range

Sort by:

* Date
* Odds
* Stake
* Profit/Loss

---

### 💰 Wallet System

* Deposit and withdraw funds
* Balance validation
* Real-time updates

---

### 🎨 UI/UX Highlights

* Clean dashboard interface
* Modal-based interactions
* Dynamic sports & tournaments
* Emoji-supported sports system

---

## 📁 Project Structure

```
bet-tracking-website/
│
├── prisma/           # Prisma schema & database config
├── routes/           # API route handlers
├── middleware/       # Authentication middleware
├── src/              # Frontend source code
│
├── server.js         # Backend entry point
├── db.js             # Prisma client setup
├── BetVault.jsx      # Main UI component
├── netlify.toml      # Netlify configuration
└── package.json
```

---

## ⚙️ Local Setup

### 1️⃣ Clone repository

```bash
git clone https://github.com/hetpatel79/bet-tracking-website.git
cd bet-tracking-website
```

### 2️⃣ Install dependencies

```bash
npm install
```

### 3️⃣ Configure environment variables

Create a `.env` file:

```env
PORT=4000
JWT_SECRET=your_secret_key
DATABASE_URL=your_neon_database_url
```

---

### 4️⃣ Setup database

```bash
npx prisma generate
npx prisma migrate dev
```

---

### 5️⃣ Start development server

```bash
npm run dev
```

---

## 🔐 Security

* Passwords hashed using bcryptjs
* JWT-based authentication for protected routes
* Relational database ensures data consistency

---

## ⚠️ Notes

* CORS is currently open (`*`) for development
* Should be restricted in production

---

## 🚀 Future Enhancements

* 📊 Chart-based analytics (graphs & trends)
* 🔐 Refresh token authentication
* 📱 Mobile-first UI improvements
* 🧾 Export reports (PDF/CSV)
* 🤖 AI-based betting insights

---

## 👨‍💻 Author

**Het Patel**
GitHub: [https://github.com/hetpatel79](https://github.com/hetpatel79)


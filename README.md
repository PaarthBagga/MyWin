# 🏆 MyWin

**Log your wins in seconds, by typing or by saying "Hey Siri, I win." An AI sorts each win, asks at most one quick question, and writes your daily, weekly and monthly recaps.**

<p align="center">
  <img src="docs/reward.png" alt="MyWin: logging a win, the green check and confetti, and a quick clarifying question" width="320">
  &nbsp;&nbsp;
  <img src="docs/dark.png" alt="MyWin in dark mode with the recap and date-grouped feed" width="320">
</p>

---

## 📌 Overview

Small wins disappear. You hit the gym, finish an assignment, finally send that application, and a week later you can't remember any of it. Journaling apps take too long, so you stop using them.

**MyWin** makes logging a win take under 5 seconds. Say it or type it, and the app does the rest: a title, a category, how hard it was, and a streak that compares you to yourself. Every log gets a little reward animation, so you actually want to come back.

---

## ✨ Features

- 🎙️ **Siri logging**: "Hey Siri, I win" then say what you did. Siri reads back your streak.
- 🤖 **AI sorting**: Gemini turns "finally applied to Stripe after putting it off for weeks" into a title, the Career category and a difficulty of 4.
- ❓ **One quick question, only when it matters**: "hit 225 on bench" gets "New PR?" because a PR changes how the win counts. "Did all my discussion posts" gets nothing.
- 🔥 **Streaks against yourself**: "3rd Gym win this week".
- ✅ **Reward moment**: a green check pops in, and hard wins (4 or 5) get a gold confetti burst.
- 📝 **Recaps**: Yesterday, Week and Month tabs with a short AI summary.
- 📅 **Feed grouped by day**: Today, Yesterday, then dates.
- 📱 **Installs to your home screen**, with light and dark mode.

---

## 🛠️ Tech Stack

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white)

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Backend:** Next.js API routes, Postgres (Docker locally, Neon in production)
- **AI:** Gemini with structured JSON output, validated with zod, plus an offline fallback
- **Voice:** an iOS Shortcut that calls the same API

---

## 🔄 How Logging a Win Works

```mermaid
flowchart LR
    A["Type it or<br/>tell Siri"] --> B["POST /api/wins"]
    B --> C["lib/ai.ts<br/>Gemini, JSON output"]
    C -- "AI down or invalid" --> D["Offline<br/>keyword parser"]
    C --> E[("Save to Postgres")]
    D --> E
    E --> F{"Needs a<br/>question?"}
    F -- no --> G["Streak +<br/>reward"]
    F -- yes --> H["Ask once:<br/>tap a chip"]
    H --> I["POST /clarify"] --> G
```

### 1️⃣ Parse

- The text goes to Gemini with a strict schema: title, one of 6 fixed categories, difficulty 1 to 5, tags, and an optional question.
- The answer is checked with zod. If Gemini is down, slow, or returns junk, a keyword parser takes over, so logging never breaks.

### 2️⃣ Save first, ask later

- The win is saved **before** any question, so nothing is lost if Siri drops or you skip it.

### 3️⃣ Ask at most once

- Only when the answer changes how the win counts, like "New PR?". The answer can bump the difficulty or fix the category.

### 4️⃣ Reward

- A streak line ("3rd Gym win this week") and the animation. Confetti only for the hard ones.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    Web["Web app<br/>home screen"] --> API["API routes<br/>bearer token"]
    Siri["Siri Shortcut"] --> API
    API --> AI["lib/ai.ts<br/>Gemini + offline fallback"]
    API --> DB[("Postgres<br/>wins table")]
```

- **One API for every client.** The web app and Siri call the same endpoints. Responses include a `message` written to be spoken out loud.
- **All AI calls live in one file**, so swapping Gemini for another model is a one-file change.
- **Every win stores its local date** (Toronto time), so "yesterday" and "this week" are always right, even though the server runs in UTC.

Every decision, with the why and the tradeoff, is in [docs/DESIGN.md](docs/DESIGN.md).

---

## 🚀 Installation & Usage

### 📌 Prerequisites

- Node.js 20+
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)

### ⚡ Quick start

```bash
npm install
cp .env.example .env.local   # set MYWIN_TOKEN (and GEMINI_API_KEY for AI)
docker compose up -d         # start Postgres
npm run dev                  # http://localhost:3000
```

Paste your `MYWIN_TOKEN` on first load. The `wins` table is created automatically. Without a Gemini key, the app still works using the offline parser.

### 🔌 API

All routes need `Authorization: Bearer <MYWIN_TOKEN>`.

| Route | What it does |
| --- | --- |
| `POST /api/wins` `{ text, difficulty? }` | Logs a win. Returns `{ id, needs_answer, message, options, streak, win }` |
| `POST /api/wins/{id}/clarify` `{ answer }` | Answers the question. Returns `{ message, streak, win }` |
| `GET /api/wins` | The 100 most recent wins |
| `GET /api/recap?period=yesterday\|week\|month` | `{ count, summary, wins }` |

---

## 🎙️ Siri Shortcut

Make a Shortcut called **I Win** so "Hey Siri, I win" logs a win.

1. **Dictate Text**, with the prompt "What did you win?"
2. **Get Contents of URL**
   - URL: `https://YOUR-APP.vercel.app/api/wins`
   - Method: `POST`
   - Headers: `Authorization` = `Bearer YOUR_TOKEN`
   - Request Body: JSON, key `text` = *Dictated Text*
3. **Get Dictionary Value** for `needs_answer` from *Contents of URL*.
4. **If** it's `1` (true):
   - **Choose from List** using the `options` value, with `message` as the prompt
   - **Get Contents of URL**: `POST` to `https://YOUR-APP.vercel.app/api/wins/[id]/clarify` (put the `id` value in the URL), same header, JSON key `answer` = *Chosen Item*
5. **Speak Text** with the `message` value.

---

## 🧠 What I Learned

### ⭐ The most important thing: speed is the product
- If logging takes more than 5 seconds, I stop doing it, so every decision was measured against that
- **In the future:** I'll find the one thing a product has to be great at and protect it first

### 🛠️ Everything else

**🤖 How to use an LLM safely in an app**
- Structured JSON output, then validate it again with zod, then fall back if anything's wrong
- **In the future:** I'll never let raw AI output touch my database

**🧯 How to design for failure**
- An offline parser and an 8 second timeout mean logging works even when the AI doesn't
- **In the future:** every external call gets a timeout and a plan B

**🔌 How to build API-first**
- One API serves both the web app and Siri, so adding voice needed no backend changes
- **In the future:** I'll design the API before the screens

**🕐 How time zones break things**
- The server runs in UTC, so "yesterday" was wrong until each win stored its local date
- **In the future:** I'll store the user's date, not just a timestamp

**🐘 How to run Postgres with Docker**
- Docker Compose locally, Neon in production, same SQL in both
- **In the future:** I can set up a real database for any project in minutes

**🎉 How small rewards change behaviour**
- A green check and confetti make logging feel good, which is the whole point
- **In the future:** I'll think about how a feature feels, not just what it does

---

## 📝 Notes

- **Single user.** One token, no accounts. It's built for me first.
- **AI is optional.** Without a Gemini key it uses the offline parser and a simple counting recap.

---

## 🔮 What's Next

- 🫙 **Jars**: time tracking where every 30 or 60 minutes of focus drops a marble in a jar
- 🔒 **Lock screen widget** to see your streak and log a win in one tap
- 👥 Accounts, so other people can use it

The full list is in [ROADMAP.md](ROADMAP.md).

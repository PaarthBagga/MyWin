# MyWin design decisions

This is how the app is built and why. Each decision has a Why and a Tradeoff.

## Architecture

```
Web app / Siri Shortcut
        |
        v
POST /api/wins --> lib/ai.ts (parse) --> Gemini | offline keyword parser
        |
        v
   wins table (Postgres)  <--  GET /api/wins, POST /api/wins/{id}/clarify, GET /api/recap
```

| File | Role |
|---|---|
| `lib/ai.ts` | The only file that talks to an AI provider: parse, answers, recaps |
| `lib/wins.ts` | Save, answer, list, date ranges and streak logic |
| `lib/db.ts` | Connection and schema |
| `lib/dates.ts` | All timezone and day math |
| `lib/auth.ts` | Bearer token check |
| `app/api/*` | Thin routes: validate, call lib, respond |
| `app/page.tsx`, `app/Celebration.tsx` | UI and the reward moment |

## Decisions

**1. API-first: one API for every client**
- *Why:* The web app and the Siri Shortcut call the same endpoints. Responses include a `message` field written to be spoken, so Siri needs no special backend.
- *Tradeoff:* Every route needs auth, and the response shape has to work for both a screen and a voice.

**2. Save first, ask later**
- *Why:* The win is written to the database before any clarifying question. If a Siri session drops or I skip the question, the win still exists. Persist, then enrich.
- *Tradeoff:* A win can exist without its answer for a while. That's fine, because answers are optional.

**3. At most one question, only when it changes how the win counts**
- *Why:* Speed is the product. If logging takes more than 5 seconds, I stop doing it. "PR or normal set?" changes how a win counts. "Which class?" doesn't, so it's never asked.
- *Tradeoff:* Less detail stored per win.

**4. The AI sits behind one file with an offline fallback**
- *Why:* `parseWin()`, `applyAnswer()` and `summarize()` are the only AI entry points. If the AI is down, slow (8 second timeout) or there's no key, a keyword parser and a counting recap take over, so logging always works. That's graceful degradation.
- *Tradeoff:* The fallback is basic, so categories and recaps get worse without AI.

**5. Never trust raw LLM output**
- *Why:* Gemini must return JSON matching a zod schema, and the result is validated again before use. Anything invalid falls back to the offline parser.
- *Tradeoff:* A bit more code, but no crashes from malformed AI responses.

**6. A fixed category list**
- *Why:* The AI picks from a fixed list (Gym, School, Career, Health, Social, Personal) instead of inventing categories. Streaks and recaps stay clean, and "Gym", "Fitness" and "Workout" never split into three.
- *Tradeoff:* Less flexible. The list is edited in code.

**7. Compare me to myself**
- *Why:* An LLM asked for "better than X% of people" will make the number up. Streaks compare me to my own history ("3rd Gym win this week"), and the recap prompt forbids inventing anything.
- *Tradeoff:* Fewer comparisons, but every one is true.

**8. Store the local date separately**
- *Why:* The server runs in UTC, but "yesterday" has to mean my yesterday in Toronto. Each win stores `local_date`, which is indexed, so day, week and month queries are simple and fast. Date math is done at noon UTC so daylight saving never shifts a day.
- *Tradeoff:* Slight duplication with `logged_at`, and one fixed timezone.

**9. A single-user bearer token**
- *Why:* The simplest secure option for one person plus a Siri Shortcut. It's compared in constant time to prevent timing attacks. The web app keeps it in localStorage on my phone.
- *Tradeoff:* No accounts. Multi-user needs a `user_id` column and real auth.

**10. Postgres**
- *Why:* The industry standard, it shows up in most backend postings, and it's ready for multi-user features. Docker Compose runs it locally, Neon hosts it for free in production.
- *Tradeoff:* Needs Docker locally instead of a zero-setup file database. All SQL lives in `lib/db.ts` and `lib/wins.ts`, so it's easy to change.

**11. A web app instead of native**
- *Why:* One codebase that installs to the home screen (web app manifest) and runs full screen. Siri works through Shortcuts without a native app.
- *Tradeoff:* iOS doesn't let web apps vibrate, and push notifications take extra work.

**12. Color as feedback**
- *Why:* Green means it counted (the check, streaks). Gold means how big it was (difficulty dots, confetti on 4 and 5). Teal is for reflection (recaps, category tags). Custard is for questions and answers. Red is only for the Log button, because red anywhere else reads as an error. The reward animation is the positive reinforcement that keeps me logging.
- *Tradeoff:* Animations have to respect prefers-reduced-motion, so they're CSS only and switch off for people who ask.

## If it had 100,000 users
1. Add `user_id` and real auth (OAuth or magic links).
2. Put AI parsing on a queue: save the raw text instantly, parse in a background worker.
3. Rate limit per user to control AI cost.
4. Precompute recaps nightly with a cron job instead of on every page load.
5. Add idempotency keys so a retried Siri request doesn't log the same win twice.

## Questions I should be able to answer
- Walk me through what happens when I say "Hey Siri, I win."
- What happens if Gemini is down?
- Why not let the AI create categories?
- How do you make sure "yesterday" is correct?
- What was the hardest part?
- What would you change?
- How would this scale?

# 🗺️ MyWin Roadmap

Ideas for what comes next. Ticked items are done.

## Up next
- [ ] 🚀 Deploy to Vercel with a Neon Postgres database
- [ ] 🎙️ Set up the "I Win" Siri Shortcut against the live app
- [ ] 🫙 **Jars**: time tracking where every 30 or 60 minutes of focus drops a marble in a jar. The timer state lives on the server, so it survives closing the app.

## Multi-user (a therapy practice wants to offer it to clients)
- [ ] 👥 **Accounts**: real sign-in, a `user_id` on every win, and each person only ever sees their own wins
- [ ] 🔐 **Privacy first**: clients may log personal things, so use a paid Gemini tier (the free tier can use inputs to improve Google's products), or turn AI off per user. Add a plain privacy policy and let users export or delete everything.
- [ ] 🧑‍⚕️ **Optional sharing**: a client can choose to share their wins or recaps with their practitioner. Off by default.
- [ ] 🇨🇦 Check Ontario privacy rules (PHIPA) with the practice before any client data goes in

## Later
- [ ] 📱 **Native app (Expo / React Native)** with haptics on every log. Same API, no backend changes.
- [ ] 🔒 **Lock screen widget**: today's win count, current streak, and a one-tap button to log a win (comes with the native app)
- [ ] 🏷️ Add Vision Twins as a category
- [ ] 🔁 Idempotency keys so a retried Siri request never logs the same win twice
- [ ] 🌙 Precompute recaps nightly with a cron job
- [ ] 🤖 Option to switch the AI from Gemini to Claude with one env var

## Someday
- [ ] 📊 Benchmarks with cited sources, like "top X% for bench press", never made up by the AI

## Done
- [x] Win storage and API (Postgres, bearer token)
- [x] AI parsing with Gemini and an offline fallback
- [x] Clarifying questions, streaks and recaps
- [x] Recap caching, so each log costs one AI call instead of two
- [x] Capture screen, palette and reward animation
- [x] Installable to the home screen

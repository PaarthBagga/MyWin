import { z } from "zod";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { parseWin } from "@/lib/ai";
import { todayLocal } from "@/lib/dates";
import { createWin, listWins, streakLine } from "@/lib/wins";

// What a client is allowed to send when logging a win.
const NewWin = z.object({
  text: z.string().trim().min(1).max(500),
  difficulty: z.number().int().min(1).max(5).optional(),
  local_date: z.iso.date().optional(), // "YYYY-MM-DD" in the user's timezone
});

// POST /api/wins: save a new win.
// The response is shaped so both the web app and Siri can use it
// (design decision 1): `message` is what Siri says out loud.
export async function POST(request: Request) {
  if (!isAuthorized(request)) return unauthorized();

  const body = await request.json().catch(() => null);
  const parsed = NewWin.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { text, difficulty, local_date = todayLocal() } = parsed.data;

  // The AI (or the offline parser) fills in title, category, tags, etc.
  const ai = await parseWin(text);

  // Save first, ask later (design decision 2): the win is stored before
  // any question is asked, so it's never lost.
  const win = await createWin({
    text,
    title: ai.title,
    category: ai.category,
    // A difficulty the user picked always beats the AI's guess.
    difficulty: difficulty ?? ai.difficulty,
    tags: ai.tags,
    question: ai.question,
    options: ai.options,
    localDate: local_date,
  });

  const streak = await streakLine(win);
  const needsAnswer = Boolean(win.question && win.options);

  return Response.json(
    {
      id: win.id,
      needs_answer: needsAnswer,
      message: needsAnswer ? win.question : `Logged: ${win.title}. ${streak}.`,
      options: needsAnswer ? win.options : null,
      streak,
      win,
    },
    { status: 201 },
  );
}

// GET /api/wins: the 100 most recent wins, newest first.
export async function GET(request: Request) {
  if (!isAuthorized(request)) return unauthorized();

  const wins = await listWins();
  return Response.json({ wins });
}

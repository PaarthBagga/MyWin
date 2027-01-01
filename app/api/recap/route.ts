import { z } from "zod";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { summarize } from "@/lib/ai";
import { addDays, periodRange } from "@/lib/dates";
import { winsBetween } from "@/lib/wins";

const Period = z.enum(["yesterday", "week", "month"]);
const NAMES = { yesterday: "yesterday", week: "this week", month: "this month" } as const;

// AI recaps are cached until the wins behind them change, so flipping between
// tabs doesn't spend Gemini quota (free tier is 5 requests a minute).
// In memory is enough for one user; it just resets when the server restarts.
const cache = new Map<string, { key: string; summary: string }>();

// GET /api/recap?period=yesterday|week|month
export async function GET(request: Request) {
  if (!isAuthorized(request)) return unauthorized();

  const period = Period.safeParse(new URL(request.url).searchParams.get("period") ?? "week");
  if (!period.success) {
    return Response.json({ error: "period must be yesterday, week or month" }, { status: 400 });
  }

  const { from, to } = periodRange(period.data);
  const wins = await winsBetween(from, to);
  // The 90 days before the period, so the AI can spot real records
  // ("your longest gym session yet") instead of making them up.
  const history = await winsBetween(addDays(from, -90), addDays(from, -1));
  // Same wins (and same answers) means the same recap.
  const slot = `${period.data}:${from}:${to}`;
  const key = wins.map((w) => `${w.id}:${w.category}:${w.difficulty}:${w.title}`).join("|");
  const hit = cache.get(slot);
  if (hit && hit.key === key) {
    return Response.json({ count: wins.length, summary: hit.summary, wins });
  }

  const { summary, fromAi } = await summarize(wins, NAMES[period.data], history.slice(-80));
  // Only cache real AI recaps, so a fallback gets retried once quota is back.
  if (fromAi) cache.set(slot, { key, summary });

  return Response.json({ count: wins.length, summary, wins });
}

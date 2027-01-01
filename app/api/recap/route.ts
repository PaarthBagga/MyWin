import { z } from "zod";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { summarize } from "@/lib/ai";
import { addDays, periodRange } from "@/lib/dates";
import { winsBetween } from "@/lib/wins";

const Period = z.enum(["yesterday", "week", "month"]);
const NAMES = { yesterday: "yesterday", week: "this week", month: "this month" } as const;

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
  const summary = await summarize(wins, NAMES[period.data], history.slice(-80));

  return Response.json({ count: wins.length, summary, wins });
}

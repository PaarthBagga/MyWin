import { z } from "zod";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { summarize } from "@/lib/ai";
import { periodRange } from "@/lib/dates";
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
  const summary = await summarize(wins, NAMES[period.data]);

  return Response.json({ count: wins.length, summary, wins });
}

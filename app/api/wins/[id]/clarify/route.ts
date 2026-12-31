import { z } from "zod";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { applyAnswer } from "@/lib/ai";
import { answerWin, getWin, streakLine } from "@/lib/wins";

const Body = z.object({ answer: z.string().trim().min(1).max(100) });

// POST /api/wins/{id}/clarify: answer the one clarifying question.
export async function POST(request: Request, ctx: RouteContext<"/api/wins/[id]/clarify">) {
  if (!isAuthorized(request)) return unauthorized();

  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "Win not found" }, { status: 404 });
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }

  const existing = await getWin(id);
  if (!existing) return Response.json({ error: "Win not found" }, { status: 404 });

  const changes = await applyAnswer(existing, parsed.data.answer);
  const win = await answerWin(id, parsed.data.answer, changes);
  const streak = await streakLine(win);

  return Response.json({ message: `Got it. ${streak}.`, streak, win });
}

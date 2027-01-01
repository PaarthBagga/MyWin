// The only file that talks to an AI provider (design decision 4).
// parseWin() tries Gemini first. If there is no key, the call fails, or the
// answer doesn't match our schema, the offline keyword parser takes over,
// so logging a win always works.

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { CATEGORIES, DESCRIPTIONS, type Category } from "@/lib/categories";

const DEFAULT_MODEL = "gemini-3.5-flash-lite"; // fast, and its free tier answered when 3.8 Flash was overloaded
// Give up and fall back after this long. Gemini can take 5-10s when it's busy.
// Logging has to answer Siri, so it gets less time than a recap (which you wait
// on in the app). Override with GEMINI_TIMEOUT_MS.
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 15000;
const RECAP_TIMEOUT_MS = TIMEOUT_MS + 10000;

// The shape every parser must return. Gemini is given this as a JSON schema,
// and its answer is validated against it again (design decision 5).
export const ParsedWinSchema = z.object({
  title: z.string().min(1).max(60),
  category: z.enum(CATEGORIES),
  difficulty: z.number().int().min(1).max(5),
  tags: z.array(z.string()).max(5),
  question: z.string().nullable(),
  options: z.array(z.string()).min(2).max(4).nullable(),
});

export type ParsedWin = z.infer<typeof ParsedWinSchema>;

export async function parseWin(text: string): Promise<ParsedWin> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.log("[MyWin] parse: offline (no GEMINI_API_KEY)");
    return parseOffline(text);
  }

  try {
    const parsed = await parseWithGemini(text, apiKey);
    console.log("[MyWin] parse: Gemini OK");
    return parsed;
  } catch (err) {
    console.warn("AI parse failed, using the offline parser:", err);
    return parseOffline(text);
  }
}

// ---------- Gemini ----------

const SYSTEM_PROMPT = `You turn a short note about a personal win into structured data.

title: a short cleaned-up version, at most 60 characters, like "Bench 225" or "Finished stats assignment".

category: exactly one of these.
${CATEGORIES.map((c) => `- ${c}: ${DESCRIPTIONS[c]}`).join("\n")}

difficulty: 1 to 5.
1 Routine: tiny or habitual (made bed, drank water).
2 Small push: normal effort (went to the gym on a regular day).
3 Solid: took real effort or time (finished an assignment).
4 Hard: a stretch, avoided for a while, or a personal best.
5 Big: milestone or breakthrough (PR, aced an exam, got an offer).
Words like "finally", "PR", "first time", "aced", "for weeks" push it up.
Words like "just", "quick", "already" push it down.

tags: 0 to 5 short lowercase words, like ["bench", "pr"].

question and options: usually both null. Ask at most one question, and only when the answer would change the difficulty, category, or a key tag. options are 2 to 4 short answer chips.
Good: "hit 225 on bench" gets question "New PR?" with options ["Yes, PR", "No"], because a PR makes it a 5.
Good: "submitted it" gets question "What was it?" with options ["Assignment", "Job app", "Other"].
If the question decides the category, the options must be exact category names from the list above, like ["Social", "Career", "Gym"].
Bad: "did all my discussion posts already" is clearly School and clearly done, so no question.
Never ask about feelings, details for their own sake, or anything the text already answers.`;

async function parseWithGemini(text: string, apiKey: string): Promise<ParsedWin> {
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
    contents: text,
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseJsonSchema: z.toJSONSchema(ParsedWinSchema),
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    },
  });

  // Never trust raw output: parse the JSON, then check it with zod.
  // Either step throwing sends us to the offline parser.
  const parsed = ParsedWinSchema.parse(JSON.parse(response.text ?? ""));

  return {
    ...parsed,
    tags: parsed.tags.map((t) => t.trim().toLowerCase()),
    // A question without options (or the reverse) is useless, so drop both.
    question: parsed.question && parsed.options ? parsed.question : null,
    options: parsed.question && parsed.options ? parsed.options : null,
  };
}

// ---------- Offline fallback ----------

const KEYWORDS: Record<Category, string[]> = {
  Gym: ["gym", "workout", "lift", "lifted", "bench", "squat", "deadlift", "run",
    "ran", "running", "jog", "miles", "km", "cardio", "swim", "pushups", "pr"],
  School: ["school", "class", "lecture", "assignment", "assignments", "homework",
    "study", "studied", "exam", "midterm", "quiz", "essay", "discussion", "lab"],
  Career: ["job", "work", "interview", "internship", "resume", "application",
    "applied", "offer", "linkedin", "networking", "recruiter", "coffee chat"],
  Health: ["sleep", "slept", "water", "meditate", "meditated", "doctor",
    "dentist", "therapy", "vitamins", "healthy", "walk", "steps"],
  Social: ["friend", "friends", "mom", "dad", "family", "called", "texted",
    "party", "hung out", "birthday"],
  Personal: [], // the fallback, so it needs no keywords
};

const UP_SIGNALS = ["finally", "pr", "first time", "aced", "for weeks"];
const DOWN_SIGNALS = ["just", "quick", "already"];

// "Hit 225 on Bench!" becomes " hit 225 on bench ". The spaces on both ends
// let us match whole words: " pr " matches "new pr" but not "practice".
function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

function has(normalized: string, phrase: string): boolean {
  return normalized.includes(` ${phrase} `);
}

export function parseOffline(text: string): ParsedWin {
  const words = normalize(text);

  // Pick the category with the most keyword hits. Ties go to the earlier one.
  let category: Category = "Personal";
  let tags: string[] = [];
  for (const c of CATEGORIES) {
    const hits = KEYWORDS[c].filter((k) => has(words, k));
    if (hits.length > tags.length) {
      category = c;
      tags = hits;
    }
  }

  let difficulty = 2; // "Small push" is the most common kind of win
  if (UP_SIGNALS.some((s) => has(words, s))) difficulty = 4;
  else if (DOWN_SIGNALS.some((s) => has(words, s))) difficulty = 1;

  return {
    title: makeTitle(text),
    category,
    difficulty,
    tags: tags.slice(0, 5),
    question: null, // the keyword parser never asks questions
    options: null,
  };
}

// Turn "Today I went to the gym for 5 hours" into "Went to the gym for 5 hours":
// drop time words and "I" at the start, "today" at the end, then capitalize
// and cut to 60 characters.
export function makeTitle(text: string): string {
  let t = text.trim().replace(/[.!]+$/, "");
  const lead = /^(today|tonight|this morning|yesterday|just|finally|so|i|i've|ive|i just|i finally)\b[\s,]*/i;
  for (let i = 0; i < 3 && lead.test(t); i++) t = t.replace(lead, "");
  t = t.replace(/\s+(today|tonight|this morning)$/i, "").trim();
  if (!t) t = text.trim();
  const title = t.charAt(0).toUpperCase() + t.slice(1);
  return title.length <= 60 ? title : title.slice(0, 57).trimEnd() + "...";
}

// ---------- Answers to the clarifying question ----------

type Fields = { category: Category; difficulty: number; tags: string[] };

// Work out what the answer changes. If it's an exact category name, that
// settles the category. Otherwise re-parse the win with the question and
// answer added, so "hit 225 on bench. New PR? Yes, PR" comes back as a 5.
export async function applyAnswer(
  win: { text: string; question: string | null; category: string; difficulty: number; tags: string[] },
  answer: string,
): Promise<Fields> {
  const picked = CATEGORIES.find((c) => c.toLowerCase() === answer.trim().toLowerCase());
  if (picked) {
    return { category: picked, difficulty: win.difficulty, tags: win.tags };
  }
  const again = await parseWin(`${win.text}. ${win.question ?? ""} ${answer}`);
  return { category: again.category, difficulty: again.difficulty, tags: again.tags };
}

// ---------- Recaps ----------

type RecapWin = { title: string; category: string; difficulty: number; local_date: string };

const RECAP_PROMPT = `You write a short recap of someone's personal wins, like a friend who's genuinely hyped for them.
2 to 4 sentences, casual and warm, written to them ("you").
Describe wins in natural words, never quote their titles. Say "hitting the gym for 5 whole hours", not "Went to the gym for 5 hours".
Call out the biggest win and say why it stands out.
You also get their earlier wins as history. Only call something a record, a first, or their longest/most yet if the history clearly proves it. Otherwise don't compare.
Never invent anything or add numbers that aren't in the wins.
No em dashes.`;

export async function summarize(
  wins: RecapWin[],
  periodName: string,
  history: RecapWin[] = [],
): Promise<{ summary: string; fromAi: boolean }> {
  if (wins.length === 0) return { summary: `No wins logged ${periodName} yet.`, fromAi: false };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { summary: summarizeOffline(wins, periodName), fromAi: false };

  try {
    const ai = new GoogleGenAI({ apiKey });
    const fmt = (w: RecapWin) => `- ${w.local_date}: ${w.title} (${w.category}, difficulty ${w.difficulty})`;
    const past = history.length ? history.map(fmt).join("\n") : "(none yet)";
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
      contents: `Period: ${periodName}\nWins this period:\n${wins.map(fmt).join("\n")}\n\nEarlier wins (history):\n${past}`,
      config: { systemInstruction: RECAP_PROMPT, abortSignal: AbortSignal.timeout(RECAP_TIMEOUT_MS) },
    });
    const text = response.text?.trim().replace(/\u2014/g, ",");
    if (!text) throw new Error("Empty recap");
    console.log("[MyWin] recap: Gemini OK");
    return { summary: text, fromAi: true };
  } catch (err) {
    console.warn("AI recap failed, using the offline recap:", err);
    return { summary: summarizeOffline(wins, periodName), fromAi: false };
  }
}

// No AI: count by category and call out the hardest win in plain words.
export function summarizeOffline(wins: RecapWin[], periodName: string): string {
  const counts = new Map<string, number>();
  for (const w of wins) counts.set(w.category, (counts.get(w.category) ?? 0) + 1);
  const parts = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => `${n} ${c}`);
  const hardest = wins.reduce((a, b) => (b.difficulty > a.difficulty ? b : a));
  const plural = wins.length === 1 ? "win" : "wins";
  const title = makeTitle(hardest.title);
  const biggest = title.charAt(0).toLowerCase() + title.slice(1);
  return `${wins.length} ${plural} ${periodName}: ${joinList(parts)}. Your biggest one: ${biggest}. Keep it going.`;
}

// ["2 Gym", "1 School"] -> "2 Gym and 1 School"
function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

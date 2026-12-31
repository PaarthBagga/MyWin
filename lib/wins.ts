import { getDb, type Win } from "@/lib/db";
import { startOfWeek } from "@/lib/dates";

// Note: queries select local_date::text so postgres.js returns
// "2026-11-09" as a string instead of turning it into a JS Date.

const COLUMNS = `id, text, title, category, difficulty, tags, logged_at,
  local_date::text as local_date, question, options, answer`;

type NewWin = {
  text: string;
  title: string;
  category: string;
  difficulty: number;
  tags: string[];
  question: string | null;
  options: string[] | null;
  localDate: string; // "YYYY-MM-DD"
};

// Save one win and return the stored row.
export async function createWin(win: NewWin): Promise<Win> {
  const sql = await getDb();
  const [row] = await sql<Win[]>`
    insert into wins (text, title, category, difficulty, tags, question, options, local_date)
    values (${win.text}, ${win.title}, ${win.category}, ${win.difficulty},
            ${win.tags}, ${win.question}, ${win.options}, ${win.localDate})
    returning ${sql.unsafe(COLUMNS)}
  `;
  return row;
}

export async function getWin(id: string): Promise<Win | null> {
  const sql = await getDb();
  const [row] = await sql<Win[]>`
    select ${sql.unsafe(COLUMNS)} from wins where id = ${id}
  `;
  return row ?? null;
}

// Store the answer to the clarifying question, plus anything the answer
// changed (a PR bumps difficulty, a category pick fixes the category).
export async function answerWin(
  id: string,
  answer: string,
  changes: { category: string; difficulty: number; tags: string[] },
): Promise<Win> {
  const sql = await getDb();
  const [row] = await sql<Win[]>`
    update wins
    set answer = ${answer}, category = ${changes.category},
        difficulty = ${changes.difficulty}, tags = ${changes.tags}
    where id = ${id}
    returning ${sql.unsafe(COLUMNS)}
  `;
  return row;
}

// The most recent wins, newest first.
export async function listWins(limit = 100): Promise<Win[]> {
  const sql = await getDb();
  return sql<Win[]>`
    select ${sql.unsafe(COLUMNS)} from wins
    order by logged_at desc
    limit ${limit}
  `;
}

// Wins with local_date between from and to (inclusive), oldest first.
export async function winsBetween(from: string, to: string): Promise<Win[]> {
  const sql = await getDb();
  return sql<Win[]>`
    select ${sql.unsafe(COLUMNS)} from wins
    where local_date between ${from} and ${to}
    order by logged_at
  `;
}

// "3rd Gym win this week". Compares me to myself (design decision 7).
export async function streakLine(win: Win): Promise<string> {
  const sql = await getDb();
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from wins
    where category = ${win.category}
      and local_date between ${startOfWeek(win.local_date)} and ${win.local_date}
  `;
  return `${ordinal(count)} ${win.category} win this week`;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

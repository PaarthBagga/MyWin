"use client";

// The whole app is one screen: log a win, see the reward, answer the
// optional question, read a recap, scroll the feed.

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Celebration from "./Celebration";
import { dayLabel, todayLocal } from "@/lib/dates";

type Win = {
  id: string;
  text: string;
  title: string;
  category: string;
  difficulty: number;
  tags: string[];
  local_date: string;
  question: string | null;
  options: string[] | null;
  answer: string | null;
};

type LogResult = {
  id: string;
  needs_answer: boolean;
  message: string;
  options: string[] | null;
  streak: string;
  win: Win;
};

type Period = "yesterday" | "week" | "month";
type Recap = { count: number; summary: string };

const TOKEN_KEY = "mywin_token";
const DIFFICULTY_NAMES = ["Routine", "Small push", "Solid", "Hard", "Big"];

// The token lives in localStorage. useSyncExternalStore reads it safely:
// null on the server (render nothing yet), "" in the browser when unset.
const TOKEN_EVENT = "mywin-token";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(TOKEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(TOKEN_EVENT, onChange);
  };
}

function readToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeToken(value: string | null) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
  window.dispatchEvent(new Event(TOKEN_EVENT));
}

export default function Home() {
  const token = useSyncExternalStore(subscribe, readToken, () => null);

  if (token === null) return null;
  if (!token) return <TokenSetup onSave={writeToken} />;
  return <WinsApp token={token} onUnauthorized={() => writeToken(null)} />;
}

// ---------- First visit: paste the token ----------

function TokenSetup({ onSave }: { onSave: (token: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <Shell>
      <h1 className="text-3xl font-bold tracking-tight">MyWin</h1>
      <p className="text-muted">Paste your MYWIN_TOKEN to get started. It stays on this device.</p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSave(value.trim());
        }}
      >
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Token"
          className="rounded-xl border border-line bg-card px-4 py-3 outline-none focus:border-fg"
        />
        <button className="rounded-xl bg-fg px-4 py-3 font-semibold text-bg">Save</button>
      </form>
    </Shell>
  );
}

// ---------- The main screen ----------

function WinsApp({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const [text, setText] = useState("");
  const [difficulty, setDifficulty] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LogResult | null>(null);
  const [answered, setAnswered] = useState<string | null>(null);
  const [wins, setWins] = useState<Win[]>([]);
  const [period, setPeriod] = useState<Period>("week");
  const [recap, setRecap] = useState<(Recap & { period: Period }) | null>(null);
  // Bumped after every log or answer, so the feed reloads.
  const [refresh, setRefresh] = useState(0);
  // The recap only reloads when asked (tab change or Update), not on every
  // log, so each log costs one AI call instead of two.
  const [recapVersion, setRecapVersion] = useState(0);
  const [recapStale, setRecapStale] = useState(false);

  // One place for every API call: adds the token and handles a bad token.
  const api = useCallback(
    async (path: string, init?: RequestInit) => {
      const res = await fetch(path, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...init?.headers,
        },
      });
      if (res.status === 401) {
        onUnauthorized();
        throw new Error("Wrong token");
      }
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Something went wrong");
      return res.json();
    },
    [token, onUnauthorized],
  );

  useEffect(() => {
    let live = true;
    api("/api/wins")
      .then((data) => live && setWins(data.wins))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [api, refresh]);

  useEffect(() => {
    let live = true;
    api(`/api/recap?period=${period}`)
      .then((data) => live && setRecap({ period, count: data.count, summary: data.summary }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [api, period, recapVersion]);

  function reloadRecap() {
    setRecapStale(false);
    setRecapVersion((n) => n + 1);
  }

  async function logWin(e?: { preventDefault: () => void }) {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    setAnswered(null);
    try {
      const data: LogResult = await api("/api/wins", {
        method: "POST",
        body: JSON.stringify({
          text,
          local_date: todayLocal(),
          ...(difficulty ? { difficulty } : {}),
        }),
      });
      setResult(data);
      setText("");
      setDifficulty(null);
      setRefresh((n) => n + 1);
      setRecapStale(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function answer(choice: string) {
    if (!result) return;
    setAnswered(choice);
    try {
      const data = await api(`/api/wins/${result.id}/clarify`, {
        method: "POST",
        body: JSON.stringify({ answer: choice }),
      });
      setResult({ ...result, needs_answer: false, streak: data.streak, win: data.win });
      setRefresh((n) => n + 1);
      setRecapStale(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const groups = groupByDay(wins);

  return (
    <Shell>
      <header className="flex items-baseline justify-between">
        <h1 className="text-3xl font-bold tracking-tight">MyWin</h1>
        <span className="text-sm text-muted">{wins.length > 0 && `${countToday(wins)} today`}</span>
      </header>

      {/* Capture */}
      <form onSubmit={logWin} className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              logWin();
            }
          }}
          placeholder="What did you win?"
          rows={2}
          maxLength={500}
          className="resize-none bg-transparent text-lg outline-none placeholder:text-muted"
          autoFocus
        />
        <div className="flex items-center justify-between gap-3">
          <DifficultyPicker value={difficulty} onChange={setDifficulty} />
          <button
            disabled={busy || !text.trim()}
            className="rounded-xl bg-jam px-6 py-2.5 font-semibold text-white transition active:scale-95 disabled:opacity-50"
          >
            {busy ? "Logging..." : "Log"}
          </button>
        </div>
        <p className="text-xs text-muted">
          {difficulty ? DIFFICULTY_NAMES[difficulty - 1] : "Difficulty is optional. Skip it and the AI guesses."}
        </p>
      </form>

      {error && <p className="text-sm text-jam">{error}</p>}

      {/* Reward moment + optional question */}
      {result && (
        <section key={result.id} className="flex flex-col gap-3">
          <Celebration title={result.win.title} streak={result.streak} difficulty={result.win.difficulty} />
          {result.needs_answer && result.options && (
            <div className="anim-rise rounded-2xl bg-custard p-4 text-[#231f20]">
              <p className="mb-3 font-medium">{result.message}</p>
              <div className="flex flex-wrap gap-2">
                {result.options.map((o) => (
                  <button
                    key={o}
                    onClick={() => answer(o)}
                    disabled={answered !== null}
                    className={`rounded-full border border-[#231f20]/20 px-4 py-1.5 text-sm font-medium transition ${
                      answered === o ? "bg-[#231f20] text-[#efe6dd]" : "bg-white/60 hover:bg-white"
                    }`}
                  >
                    {o}
                  </button>
                ))}
                <button
                  onClick={() => setResult({ ...result, needs_answer: false })}
                  className="px-3 py-1.5 text-sm text-[#231f20]/60"
                >
                  Skip
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Recap */}
      <section className="flex flex-col gap-3">
        <div className="flex gap-1 rounded-xl bg-card p-1">
          {(["yesterday", "week", "month"] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => {
                setPeriod(p);
                setRecapStale(false);
              }}
              className={`flex-1 rounded-lg py-1.5 text-sm font-medium capitalize transition ${
                period === p ? "bg-teal text-[#231f20]" : "text-muted"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="rounded-2xl border-l-4 border-teal bg-card p-4">
          {recap && recap.period === period ? (
            <>
              <div className="mb-1 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-ink">
                  {recap.count} {recap.count === 1 ? "win" : "wins"}
                </p>
                {recapStale && (
                  <button onClick={reloadRecap} className="text-xs font-semibold text-teal-ink underline">
                    Update
                  </button>
                )}
              </div>
              <p className="leading-relaxed">{recap.summary}</p>
            </>
          ) : (
            <p className="text-muted">Writing your recap...</p>
          )}
        </div>
      </section>

      {/* Feed, grouped by day */}
      <section className="flex flex-col gap-5">
        {groups.length === 0 && <p className="text-center text-muted">No wins yet. Log your first one above.</p>}
        {groups.map(([day, dayWins]) => (
          <div key={day} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted">{dayLabel(day)}</h2>
            {dayWins.map((w) => (
              <article key={w.id} className="flex items-start justify-between gap-3 rounded-xl bg-card px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{w.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-teal/25 px-2 py-0.5 font-medium text-teal-ink">{w.category}</span>
                    {w.answer && w.answer !== w.category && (
                      <span className="rounded-full bg-custard px-2 py-0.5 text-[#231f20]">{w.answer}</span>
                    )}
                  </div>
                </div>
                <Dots n={w.difficulty} />
              </article>
            ))}
          </div>
        ))}
      </section>
    </Shell>
  );
}

// ---------- Small pieces ----------

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 py-8">{children}</main>;
}

function DifficultyPicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label="Difficulty">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={DIFFICULTY_NAMES[n - 1]}
          onClick={() => onChange(value === n ? null : n)}
          className={`h-8 w-8 rounded-full border-2 text-sm font-semibold transition ${
            value !== null && n <= value
              ? "border-gold bg-gold text-[#231f20]"
              : "border-line text-muted hover:border-gold"
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

function Dots({ n }: { n: number }) {
  return (
    <div className="flex shrink-0 gap-1 pt-1.5" aria-label={`Difficulty ${n} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i <= n ? "bg-gold-ink" : "bg-line"}`} />
      ))}
    </div>
  );
}

function groupByDay(wins: Win[]): [string, Win[]][] {
  const map = new Map<string, Win[]>();
  for (const w of wins) {
    if (!map.has(w.local_date)) map.set(w.local_date, []);
    map.get(w.local_date)!.push(w);
  }
  return [...map.entries()];
}

function countToday(wins: Win[]): number {
  const today = todayLocal();
  return wins.filter((w) => w.local_date === today).length;
}

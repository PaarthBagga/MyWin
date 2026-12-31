"use client";

// The reward moment (design decision 12). A green check pops in with a
// ring pulse, the streak shows in green, and hard wins (4 or 5) get a gold
// confetti burst. All CSS animation, no libraries. globals.css turns the
// motion off for people who prefer reduced motion.

const PIECES = 26;

// A tiny repeatable "random" number between 0 and 1 for piece i.
// React wants render to be pure, so no Math.random() here.
function rand(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export default function Celebration({
  title,
  streak,
  difficulty,
}: {
  title: string;
  streak: string;
  difficulty: number;
}) {
  // Spread the pieces around a circle with a bit of jitter.
  const confetti =
    difficulty < 4
      ? []
      : Array.from({ length: PIECES }, (_, i) => {
          const angle = (i / PIECES) * Math.PI * 2 + rand(i, 1) * 0.3;
          const dist = 70 + rand(i, 2) * 70;
          return {
            x: `${Math.cos(angle) * dist}px`,
            y: `${Math.sin(angle) * dist - 20}px`,
            r: `${Math.round(rand(i, 3) * 540 - 270)}deg`,
            delay: `${Math.round(rand(i, 4) * 120)}ms`,
            wide: i % 3 === 0,
          };
        });

  return (
    <div className="anim-rise flex flex-col items-center gap-3 py-2 text-center">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="anim-ring absolute inset-0 rounded-full bg-green" />
        {confetti.map((p, i) => (
          <span
            key={i}
            className={`anim-burst absolute left-1/2 top-1/2 rounded-sm bg-gold ${p.wide ? "h-1.5 w-3" : "h-2 w-2"}`}
            style={
              {
                "--x": p.x,
                "--y": p.y,
                "--r": p.r,
                animationDelay: p.delay,
              } as React.CSSProperties
            }
          />
        ))}
        <span className="anim-pop relative flex h-16 w-16 items-center justify-center rounded-full bg-green text-white">
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={3}>
            <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
      <div>
        <p className="text-lg font-semibold">{title}</p>
        <p className="text-sm font-medium text-green">{streak}</p>
      </div>
    </div>
  );
}

"use client";

import { type CSSProperties, useEffect, useId, useRef, useState } from "react";

// The home page's chart-table motif: a compass rose with rhumb lines running out across the
// page, as on a sea chart. Purely decorative (aria-hidden), and only on wide screens.
// On load the lines draw out and the card swings and settles on north. With a mouse, the card
// turns to point at the pointer while it is over the top of the page, and settles back when it
// leaves. With reduced motion it is a still drawing.

const round = (n: number) => Math.round(n * 1000) / 1000;
const RHUMBS = Array.from({ length: 32 }, (_, i) => i);
const TICKS = Array.from({ length: 72 }, (_, i) => i);
const CARDINALS = [
  { letter: "N", angle: 0 },
  { letter: "E", angle: 90 },
  { letter: "S", angle: 180 },
  { letter: "W", angle: 270 },
];

function at(angleDeg: number, radius: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [round(Math.sin(a) * radius), round(-Math.cos(a) * radius)];
}

/** One point of the rose: a long kite, one half filled and one half drawn, as on old charts. */
function Point({ angle, length, width, fill }: { angle: number; length: number; width: number; fill: string }) {
  const tip = at(angle, length);
  const left = at(angle - 90, width);
  const right = at(angle + 90, width);
  return (
    <g>
      <path d={`M0 0L${tip[0]} ${tip[1]}L${left[0]} ${left[1]}Z`} fill={fill} />
      <path
        d={`M0 0L${tip[0]} ${tip[1]}L${right[0]} ${right[1]}Z`}
        fill="var(--sheet)"
        stroke="var(--ink)"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function HeroRose() {
  const zone = useRef<HTMLDivElement>(null);
  const rose = useRef<HTMLDivElement>(null);
  const [turn, setTurn] = useState(0);
  const maskId = useId();
  const fadeId = useId();

  useEffect(() => {
    const area = zone.current?.parentElement;
    const card = rose.current;
    if (!area || !card) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mouse = window.matchMedia("(pointer: fine)");
    let last = 0;
    const move = (event: PointerEvent) => {
      if (still.matches || !mouse.matches) return;
      const box = card.getBoundingClientRect();
      if (box.width === 0) return;
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      const target = (Math.atan2(dx, -dy) * 180) / Math.PI;
      // Take the short way round, so the card never spins a full turn to cross north.
      let next = target;
      while (next - last > 180) next -= 360;
      while (next - last < -180) next += 360;
      last = next;
      setTurn(next);
    };
    const leave = () => {
      last = Math.round(last / 360) * 360;
      setTurn(last);
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={zone} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden xl:block">
      {/* Rhumb lines, centred on the rose and fading out before they reach the headline. */}
      <div className="absolute inset-0 overflow-hidden">
        <svg
          viewBox="-700 -700 1400 1400"
          className="absolute top-1/2 right-[11rem] size-[1400px] translate-x-1/2 -translate-y-1/2"
        >
          <defs>
            <radialGradient id={fadeId}>
              <stop offset="0.12" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.2" stopColor="#fff" stopOpacity="1" />
              <stop offset="0.55" stopColor="#fff" stopOpacity="0.35" />
              <stop offset="0.9" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <mask id={maskId}>
              <rect x="-700" y="-700" width="1400" height="1400" fill={`url(#${fadeId})`} />
            </mask>
          </defs>
          <g mask={`url(#${maskId})`}>
            {RHUMBS.map((i) => {
              const [x, y] = at(i * 11.25, 700);
              return (
                <line
                  key={i}
                  x1="0"
                  y1="0"
                  x2={x}
                  y2={y}
                  pathLength={1}
                  className="tc-rhumb"
                  style={{ "--i": i % 8 } as CSSProperties}
                  stroke={i === 0 ? "var(--signal)" : "var(--ink)"}
                  strokeOpacity={i === 0 ? 0.55 : i % 4 === 0 ? 0.2 : 0.1}
                  strokeWidth={i % 4 === 0 ? 1.2 : 0.8}
                />
              );
            })}
          </g>
        </svg>
      </div>

      <div ref={rose} className="absolute top-1/2 right-[2rem] size-[18rem] -translate-y-1/2">
        <svg viewBox="-110 -110 220 220" className="size-full overflow-visible">
          {/* The fixed lubber mark: where north is on the chart. */}
          <path d="M-5 -108 L5 -108 L0 -99 Z" fill="var(--signal)" />
          <circle r="98" fill="var(--paper)" stroke="var(--ink)" strokeOpacity="0.8" strokeWidth="1.2" />
          <g className="tc-settle">
            <g className="tc-follow" style={{ transform: `rotate(${turn}deg)` }}>
              <circle r="90" fill="none" stroke="var(--ink)" strokeOpacity="0.35" />
              <circle r="70" fill="none" stroke="var(--ink)" strokeOpacity="0.3" strokeDasharray="1.5 3" />
              {TICKS.map((i) => {
                const [x1, y1] = at(i * 5, i % 6 === 0 ? 80 : 85);
                const [x2, y2] = at(i * 5, 90);
                return (
                  <line
                    key={i}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="var(--ink)"
                    strokeOpacity={i % 6 === 0 ? 0.8 : 0.45}
                    strokeWidth={i % 18 === 0 ? 1.4 : 0.8}
                  />
                );
              })}
              {[45, 135, 225, 315].map((angle) => (
                <Point key={angle} angle={angle} length={46} width={7} fill="var(--ink-soft)" />
              ))}
              {[90, 180, 270].map((angle) => (
                <Point key={angle} angle={angle} length={66} width={10} fill="var(--ink)" />
              ))}
              <Point angle={0} length={66} width={10} fill="var(--signal)" />
              <circle r="4" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.2" />
              {CARDINALS.map(({ letter, angle }) => {
                const [x, y] = at(angle, 75.5);
                return (
                  <text
                    key={letter}
                    x={x}
                    y={y}
                    transform={`rotate(${angle} ${x} ${y})`}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="9"
                    fontWeight="600"
                    fill={letter === "N" ? "var(--signal-ink)" : "var(--ink)"}
                    className="font-mono"
                  >
                    {letter}
                  </text>
                );
              })}
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}

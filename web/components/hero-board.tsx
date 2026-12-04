"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { BoardTile } from "@/components/hero-board-three";
import { VERDICTS, VerdictGlyph } from "@/components/verdict";
import type { Verdict } from "@/lib/api";
import { answerFor, comparison, QUESTIONS, type Question } from "@/lib/results";
import { STATE_NAMES } from "@/lib/states";
import shapes from "@/lib/us-shapes.json";

// The three.js board loads after the page, in its own chunk. Until then, and wherever WebGL
// is missing, a flat drawing of the same tiles stands in.
const HeroBoardThree = dynamic(() => import("@/components/hero-board-three"), {
  ssr: false,
});

const CYCLE_MS = 5200;
// State outlines, pre-projected (Albers USA, Alaska and Hawaii inset) by scripts/build-us-shapes.mjs.
const SHAPES = shapes.states as Record<string, number[][][][]>;

const FLAT: Record<Verdict | "none", string> = {
  allowed: "var(--map-ok)",
  allowed_with_conditions: "var(--map-warn)",
  not_allowed: "#c0392b",
  silent: "#24332f",
  not_applicable: "#24332f",
  none: "#1b2a26",
};

const LEGEND: { verdict: Verdict; swatch: string; height: string }[] = [
  { verdict: "allowed", swatch: "bg-map-ok text-ink", height: "tallest" },
  {
    verdict: "allowed_with_conditions",
    swatch: "bg-map-warn text-ink",
    height: "half height",
  },
  {
    verdict: "not_allowed",
    swatch: "bg-[#c0392b] text-white",
    height: "almost flat",
  },
  {
    verdict: "silent",
    swatch: "border border-dotted border-white/70 text-white",
    height: "an outline",
  },
];

function tilesFor(question: Question): BoardTile[] {
  const byCode = new Map(comparison.states.map((state) => [state.code, state]));
  return Object.keys(SHAPES).map((code) => {
    const state = byCode.get(code);
    return {
      code,
      verdict: state ? (answerFor(state, question)?.verdict ?? null) : null,
    };
  });
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (callback: () => void) => {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};

// One SVG path per state, built once: every ring of every part.
const PATHS: Record<string, string> = Object.fromEntries(
  Object.entries(SHAPES).map(([code, polygons]) => [
    code,
    polygons
      .flatMap((rings) =>
        rings.map((ring) => `M${ring.map(([x, y]) => `${x} ${y}`).join("L")}Z`),
      )
      .join(""),
  ]),
);

/** The flat stand-in: the same map seen from above, in the same colours. */
function FlatBoard({ tiles }: { tiles: BoardTile[] }) {
  return (
    <svg
      viewBox="-60 -40 1095 690"
      className="size-full p-[4%]"
      aria-hidden="true"
    >
      {tiles.map((tile) => {
        const verdict = tile.verdict ?? "none";
        return (
          <path
            key={tile.code}
            d={PATHS[tile.code]}
            fill={FLAT[verdict]}
            fillRule="evenodd"
            stroke={
              verdict === "silent" ? "#b9c7c2" : "rgb(255 255 255 / 0.18)"
            }
            strokeWidth="1"
            strokeDasharray={verdict === "silent" ? "3 3" : undefined}
          />
        );
      })}
    </svg>
  );
}

/**
 * Whether WebGL runs on a graphics card. Without one (a software renderer such as SwiftShader),
 * the 3D map would load the processor for little gain, so the flat map stays and the 3D code is
 * never fetched. The probe's context is released straight away.
 */
function hasGraphicsCard(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return false;
    const plain = String(gl.getParameter(gl.RENDERER));
    const debug = /webkit/i.test(plain)
      ? gl.getExtension("WEBGL_debug_renderer_info")
      : null;
    const name = debug
      ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
      : plain;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !/swiftshader|llvmpipe|softpipe|software/i.test(name);
  } catch {
    return false;
  }
}

export function HeroBoard() {
  const [index, setIndex] = useState(1); // opens on Medicaid, live video
  const [chosen, setChosen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<{
    code: string;
    x: number;
    y: number;
  } | null>(null);
  const [visible, setVisible] = useState(true);
  const [wake, setWake] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const still = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => true,
  );

  const question = QUESTIONS[index];
  const tiles = useMemo(() => tilesFor(question), [question]);
  const answers = useMemo(
    () => new Map(tiles.map((tile) => [tile.code, tile.verdict])),
    [tiles],
  );

  const onReady = useCallback(() => setReady(true), []);
  const onFail = useCallback(() => setFailed(true), []);
  const onHover = useCallback(
    (code: string | null, at: { x: number; y: number } | null) => {
      setHover(code && at ? { code, ...at } : null);
    },
    [],
  );

  // The 3D map starts as soon as the page is interactive: its code downloads in parallel and it
  // builds a few states per frame, so it never holds up the page. The flat map shows the same
  // answers until it is ready. Waiting for the whole page to load used to cost seconds.
  useEffect(() => {
    let idle = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const go = () => (hasGraphicsCard() ? setWake(true) : setFailed(true));
    if ("requestIdleCallback" in window)
      idle = window.requestIdleCallback(go, { timeout: 250 });
    else timer = setTimeout(go, 50);
    return () => {
      if (idle) window.cancelIdleCallback(idle);
      if (timer) clearTimeout(timer);
    };
  }, []);

  // Only cycle while the board is on screen and nobody has picked a question.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (still || chosen || !visible || hover) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible")
        setIndex((i) => (i + 1) % QUESTIONS.length);
    }, CYCLE_MS);
    return () => clearInterval(timer);
  }, [still, chosen, visible, hover]);

  const hovered = hover ? answers.get(hover.code) : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div ref={box} className="relative aspect-[16/10] w-full">
        <div
          className={`absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none ${ready && !failed ? "opacity-0" : ""}`}
        >
          <FlatBoard tiles={tiles} />
        </div>
        {failed || !wake ? null : (
          <div className="absolute inset-0">
            <HeroBoardThree
              tiles={tiles}
              still={still}
              onReady={onReady}
              onFail={onFail}
              onHover={onHover}
            />
          </div>
        )}
        {hover ? (
          <p
            aria-hidden="true"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] border border-white/20 bg-[#0b1513] px-2.5 py-1.5 text-[13px] whitespace-nowrap text-white shadow-lg"
            style={{ left: hover.x, top: hover.y }}
          >
            <span className="font-semibold">{STATE_NAMES[hover.code]}</span>
            <span className="text-white/75">
              {" · "}
              {hovered ? VERDICTS[hovered].word : "Not read yet"}
            </span>
          </p>
        ) : null}
      </div>

      <div className="space-y-3">
        <p className="min-h-[2.6em] text-[15px] leading-snug text-white sm:text-[17px]">
          <span key={question.id} className="tc-roll">
            {question.ask}
          </span>
        </p>
        <div
          role="group"
          aria-label="Question shown on the board"
          className="grid grid-cols-2 gap-px border border-white/20 bg-white/20 sm:grid-cols-4"
        >
          {QUESTIONS.map((item, i) => {
            const selected = i === index;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setIndex(i);
                  setChosen(true);
                }}
                className={`press relative flex min-h-11 items-center gap-2 px-3 text-left text-[13px] leading-tight font-medium focus-visible:z-10 ${selected ? "bg-white text-ink" : "bg-ink text-white/85 hover:bg-[#1f302c] hover:text-white"}`}
              >
                <span
                  aria-hidden="true"
                  className={`size-2 shrink-0 rotate-45 border ${selected ? "border-signal bg-signal" : "border-white/50"}`}
                />
                {item.short}
              </button>
            );
          })}
        </div>
        <ul
          className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-white/80"
          aria-label="How to read the board"
        >
          {LEGEND.map(({ verdict, swatch, height }) => (
            <li key={verdict} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`grid size-4 place-items-center ${swatch}`}
              >
                <VerdictGlyph verdict={verdict} size={11} />
              </span>
              {VERDICTS[verdict].short}, {height}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-4 border border-white/15 bg-[#1b2a26]"
            />
            Not read yet, a faint plate
          </li>
        </ul>
      </div>
    </div>
  );
}

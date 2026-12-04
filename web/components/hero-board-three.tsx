"use client";

import { useEffect, useRef } from "react";
import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  Path,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  Shape,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

import type { Verdict } from "@/lib/api";
import shapes from "@/lib/us-shapes.json";

export type BoardTile = { code: string; verdict: Verdict | null };

// Height is the second cue beside colour: allowed stands tallest, then with conditions; not
// allowed lies almost flat; silent is a bare outline; a state not read yet is a faint plate.
const HEIGHT: Record<Verdict | "none", number> = {
  allowed: 1.25,
  allowed_with_conditions: 0.72,
  not_allowed: 0.13,
  silent: 0.07,
  not_applicable: 0.07,
  none: 0.03,
};
const COLOUR: Record<Verdict | "none", number> = {
  allowed: 0x2f9a5f,
  allowed_with_conditions: 0xdfa52c,
  not_allowed: 0xc0392b,
  silent: 0x24332f,
  not_applicable: 0x24332f,
  none: 0x1b2a26,
};
const EDGE: Record<Verdict | "none", [number, number]> = {
  allowed: [0x0d2b1b, 0.55],
  allowed_with_conditions: [0x3b2a05, 0.5],
  not_allowed: [0x2a0705, 0.5],
  silent: [0xb9c7c2, 0.75],
  not_applicable: [0xb9c7c2, 0.5],
  none: [0xffffff, 0.12],
};

// State outlines, pre-projected (Albers USA, Alaska and Hawaii inset) by scripts/build-us-shapes.mjs.
const SHAPES = shapes.states as Record<string, number[][][][]>;
const [, , MAP_W, MAP_H] = shapes.bbox;
const SCALE = 12.2 / MAP_W;
const SIGNAL = 0xe4570e;
const WHITE = 0xffffff;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeBack = (t: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

function ring(radius: number, segments = 160): BufferGeometry {
  const points: Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    points.push(new Vector3(Math.sin(a) * radius, 0, -Math.cos(a) * radius));
  }
  return new BufferGeometry().setFromPoints(points);
}

function spokes(inner: number, outer: number, count: number): BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r0 = i % (count / 4) === 0 ? inner * 0.55 : inner;
    positions.push(
      Math.sin(a) * r0,
      0,
      -Math.cos(a) * r0,
      Math.sin(a) * outer,
      0,
      -Math.cos(a) * outer,
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return geometry;
}

const CORNER = Math.cos((40 * Math.PI) / 180);

/**
 * The block's edges, straight from its outline: each ring at the table and at the top, and an
 * upright line at every corner sharper than 40 degrees. The same lines EdgesGeometry finds,
 * without testing every triangle. Points are (x, y) in the shape's plane; after the block is
 * turned upright a point at depth d sits at (x, d, -y).
 */
function outlineEdges(rings: Vector2[][]): BufferGeometry {
  const positions: number[] = [];
  for (const ring of rings) {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      positions.push(a.x, 0, -a.y, b.x, 0, -b.y, a.x, 1, -a.y, b.x, 1, -b.y);
      const before = ring[(i - 1 + n) % n];
      const inX = a.x - before.x;
      const inY = a.y - before.y;
      const outX = b.x - a.x;
      const outY = b.y - a.y;
      const turn =
        (inX * outX + inY * outY) /
        (Math.hypot(inX, inY) * Math.hypot(outX, outY) || 1);
      if (turn < CORNER) positions.push(a.x, 0, -a.y, a.x, 1, -a.y);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return geometry;
}

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

type TileState = {
  code: string;
  mesh: Mesh;
  material: MeshLambertMaterial;
  edges: LineSegments;
  edgeMaterial: LineBasicMaterial;
  from: number;
  to: number;
  now: number;
  next: Verdict | "none";
  /** The answer whose colour the tile shows now (the old one until it swaps mid-change). */
  shown: Verdict | "none";
  swapped: boolean;
  delay: number;
  lift: number;
  liftTo: number;
};

/**
 * Every state as a block on a chart table, lit from the upper left and drawn with edges.
 * When the tiles change, each block sinks to the table and rises with its new answer, in a
 * wave from west to east. It renders only while something moves; with reduced motion it is
 * drawn once in its final state. Pointer tilt and hover are reported back as a state code.
 */
export default function HeroBoardThree({
  tiles,
  still,
  onReady,
  onFail,
  onHover,
}: {
  tiles: BoardTile[];
  still: boolean;
  onReady: () => void;
  onFail: () => void;
  onHover: (code: string | null, at: { x: number; y: number } | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apply = useRef<((tiles: BoardTile[]) => void) | null>(null);
  const first = useRef(tiles);
  const stillRef = useRef(still);
  const hoverRef = useRef(onHover);

  useEffect(() => {
    stillRef.current = still;
    hoverRef.current = onHover;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      onFail();
      return;
    }

    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 16 / 10, 0.1, 100);
    camera.position.set(0, 10.4, 11.6);
    camera.lookAt(0, -0.7, 0.25);

    // Lit from the upper left, with soft shadows on the table, so height reads as height.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    scene.add(new AmbientLight(WHITE, 1.25));
    const sun = new DirectionalLight(WHITE, 2.4);
    sun.position.set(-7, 11, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.radius = 4;
    scene.add(sun);

    const board = new Group();
    scene.add(board);

    const disposables: { dispose: () => void }[] = [];
    const keep = <T extends { dispose: () => void }>(thing: T) => {
      disposables.push(thing);
      return thing;
    };

    // The table's compass: rings, rhumb lines and an orange north mark, under the tiles.
    const faint = keep(
      new LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.1 }),
    );
    const fainter = keep(
      new LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.06 }),
    );
    const signal = keep(new LineBasicMaterial({ color: SIGNAL }));
    const table = new Group();
    table.position.y = -0.02;
    table.add(new LineLoop(keep(ring(7.6)), faint));
    table.add(new LineLoop(keep(ring(7.25)), fainter));
    table.add(new LineSegments(keep(spokes(7.25, 7.6, 72)), faint));
    table.add(new LineSegments(keep(spokes(2.2, 11, 32)), fainter));
    const north = keep(
      new BufferGeometry().setFromPoints([
        new Vector3(0, 0, -7.6),
        new Vector3(0, 0, -8.5),
      ]),
    );
    table.add(new LineSegments(north, signal));
    board.add(table);
    const floor = new Mesh(
      keep(new PlaneGeometry(40, 40)),
      keep(new ShadowMaterial({ color: 0x000000, opacity: 0.38 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    board.add(floor);

    // Each state's real outline, extruded one unit up; its height is then set by scale. The
    // blocks are built a few at a time, one batch per frame, so no single task holds up the page.
    const byCode = new Map(
      first.current.map((tile) => [tile.code, tile.verdict]),
    );
    const states: TileState[] = [];
    const build = (code: string, polygons: number[][][][]): TileState => {
      const verdict = byCode.get(code) ?? "none";
      const toPoint = ([x, y]: number[]) =>
        new Vector2((x - MAP_W / 2) * SCALE, -(y - MAP_H / 2) * SCALE);
      const rings = polygons.map((part) =>
        part.map((ring) => ring.map(toPoint)),
      );
      const outlines = rings.map(([outer, ...holes]) => {
        const shape = new Shape(outer);
        shape.holes = holes.map((hole) => new Path(hole));
        return shape;
      });
      const geometry = keep(
        new ExtrudeGeometry(outlines, { depth: 1, bevelEnabled: false }),
      );
      geometry.rotateX(-Math.PI / 2);
      const material = keep(
        new MeshLambertMaterial({ color: COLOUR[verdict] }),
      );
      const mesh = new Mesh(geometry, material);
      mesh.userData.code = code;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.scale.y = 0.001;
      const edgeMaterial = keep(
        new LineBasicMaterial({
          color: EDGE[verdict][0],
          transparent: true,
          opacity: EDGE[verdict][1],
        }),
      );
      const edges = new LineSegments(
        keep(outlineEdges(rings.flat())),
        edgeMaterial,
      );
      mesh.add(edges);
      board.add(mesh);
      // The wave runs west to east (and a little north to south), from each state's middle.
      const xs = polygons.flatMap((part) => part[0].map(([x]) => x));
      const ys = polygons.flatMap((part) => part[0].map(([, y]) => y));
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2 / MAP_W;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2 / MAP_H;
      return {
        code,
        mesh,
        material,
        edges,
        edgeMaterial,
        from: 0,
        to: HEIGHT[verdict],
        now: 0,
        next: verdict,
        shown: verdict,
        swapped: true,
        delay: (cx * 11 + cy * 3) * 36,
        lift: 0,
        liftTo: 0,
      };
    };

    const highlight = new Color();
    const paint = (tile: TileState, hovered: boolean) => {
      const verdict = tile.shown;
      highlight.setHex(COLOUR[verdict]);
      if (hovered) highlight.lerp(new Color(WHITE), 0.22);
      tile.material.color.copy(highlight);
      tile.edgeMaterial.color.setHex(hovered ? WHITE : EDGE[verdict][0]);
      tile.edgeMaterial.opacity = hovered ? 0.9 : EDGE[verdict][1];
    };

    let hovered: string | null = null;
    const tilt = { x: 0, y: 0, toX: 0, toY: 0 };
    let start = performance.now();
    let duration = 800;
    let sink = false;
    let frame = 0;

    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        renderer.setSize(width, height, false);
        camera.aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
        camera.updateProjectionMatrix();
      }
    };

    const place = (tile: TileState) => {
      const h = Math.max(tile.now + tile.lift, 0.001);
      tile.mesh.scale.y = h;
    };

    const step = (time: number) => {
      frame = 0;
      size();
      let moving = false;
      for (const tile of states) {
        const p = Math.min(
          Math.max((time - start - tile.delay) / duration, 0),
          1,
        );
        if (sink) {
          // Down to the table, swap the answer, and up again past the mark before settling.
          if (p < 0.38)
            tile.now = tile.from + (0.02 - tile.from) * easeOut(p / 0.38);
          else {
            if (!tile.swapped) {
              tile.swapped = true;
              tile.shown = tile.next;
              paint(tile, tile.code === hovered);
            }
            tile.now = 0.02 + (tile.to - 0.02) * easeBack((p - 0.38) / 0.62);
          }
        } else {
          tile.now = tile.from + (tile.to - tile.from) * easeBack(p);
        }
        if (p < 1) moving = true;
        tile.lift += (tile.liftTo - tile.lift) * 0.25;
        if (Math.abs(tile.liftTo - tile.lift) > 0.002) moving = true;
        else tile.lift = tile.liftTo;
        place(tile);
      }
      tilt.x += (tilt.toX - tilt.x) * 0.08;
      tilt.y += (tilt.toY - tilt.y) * 0.08;
      if (
        Math.abs(tilt.toX - tilt.x) > 0.0005 ||
        Math.abs(tilt.toY - tilt.y) > 0.0005
      )
        moving = true;
      board.rotation.x = tilt.x;
      board.rotation.y = tilt.y;
      renderer.render(scene, camera);
      if (moving) frame = requestAnimationFrame(step);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };

    const settleNow = () => {
      for (const tile of states) {
        tile.now = tile.to;
        tile.from = tile.to;
        tile.swapped = true;
        tile.shown = tile.next;
        paint(tile, tile.code === hovered);
        place(tile);
      }
      size();
      renderer.render(scene, camera);
    };

    let cancelled = false;
    const begin = async () => {
      const entries = Object.entries(SHAPES);
      for (let i = 0; i < entries.length; i += 8) {
        for (const [code, polygons] of entries.slice(i, i + 8))
          states.push(build(code, polygons));
        await nextFrame();
        if (cancelled) return;
      }
      // Shaders compile off the main thread where the browser allows it, so the first frame
      // does not stall on them.
      size();
      await renderer.compileAsync(scene, camera);
      if (cancelled) return;
      if (stillRef.current) settleNow();
      else {
        start = performance.now() + 60;
        wake();
      }
      onReady();
    };
    void begin().catch(() => !cancelled && onFail());

    apply.current = (next: BoardTile[]) => {
      const verdicts = new Map(next.map((tile) => [tile.code, tile.verdict]));
      for (const [code, verdict] of verdicts) byCode.set(code, verdict); // for blocks not built yet
      for (const tile of states) {
        const verdict = verdicts.get(tile.code) ?? "none";
        tile.from = tile.now;
        tile.to = HEIGHT[verdict];
        tile.next = verdict;
        tile.swapped = false;
      }
      if (stillRef.current) {
        settleNow();
        return;
      }
      sink = true;
      duration = 760;
      start = performance.now();
      wake();
    };

    const raycaster = new Raycaster();
    const pointer = new Vector2();
    const move = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      if (!stillRef.current && event.pointerType === "mouse") {
        tilt.toX = -ny * 0.06;
        tilt.toY = nx * 0.1;
      }
      pointer.set(nx, ny);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(
        states.map((tile) => tile.mesh),
        false,
      )[0];
      const code = (hit?.object.userData.code as string | undefined) ?? null;
      if (code !== hovered) {
        const before = states.find((tile) => tile.code === hovered);
        const after = states.find((tile) => tile.code === code);
        if (before) {
          before.liftTo = 0;
          paint(before, false);
        }
        if (after) {
          after.liftTo = stillRef.current ? 0 : 0.18;
          paint(after, true);
        }
        hovered = code;
      }
      hoverRef.current(
        code,
        code
          ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
          : null,
      );
      if (stillRef.current) {
        renderer.render(scene, camera);
        return;
      }
      wake();
    };
    const leave = () => {
      tilt.toX = 0;
      tilt.toY = 0;
      const before = states.find((tile) => tile.code === hovered);
      if (before) {
        before.liftTo = 0;
        paint(before, false);
      }
      hovered = null;
      hoverRef.current(null, null);
      if (stillRef.current) renderer.render(scene, camera);
      else wake();
    };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);

    const resize = new ResizeObserver(() => {
      size();
      renderer.render(scene, camera);
    });
    resize.observe(canvas);

    return () => {
      cancelled = true;
      if (frame) cancelAnimationFrame(frame);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      resize.disconnect();
      apply.current = null;
      disposables.forEach((thing) => thing.dispose());
      renderer.dispose();
    };
  }, [onReady, onFail]);

  useEffect(() => {
    if (tiles !== first.current) apply.current?.(tiles);
  }, [tiles]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block size-full touch-pan-y"
    />
  );
}

'use client';

import { mulberry32, TAU } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './shatter.module.css';

const SEEDS = 26;
const GRAVITY = 1500;
const FALL_SECONDS = 1.1;
const RETURN_K = 90;
const RETURN_DAMP = 15;

type Shard = {
  /** Polygon in pane coordinates, flat [x0, y0, x1, y1, ...]. */
  poly: number[];
  /** Centroid when whole. */
  ox: number;
  oy: number;
  x: number;
  y: number;
  a: number;
  vx: number;
  vy: number;
  va: number;
  accent: boolean;
};

type Pane = { x: number; y: number; w: number; h: number };

/** Keep the part of `poly` where nx * x + ny * y <= c. */
function clip(poly: number[], nx: number, ny: number, c: number) {
  const out: number[] = [];
  const n = poly.length / 2;
  for (let i = 0; i < n; i++) {
    const ax = poly[i * 2];
    const ay = poly[i * 2 + 1];
    const j = (i + 1) % n;
    const bx = poly[j * 2];
    const by = poly[j * 2 + 1];
    const da = nx * ax + ny * ay - c;
    const db = nx * bx + ny * by - c;
    if (da <= 0) out.push(ax, ay);
    if (da <= 0 !== db <= 0) {
      const t = da / (da - db);
      out.push(ax + (bx - ax) * t, ay + (by - ay) * t);
    }
  }
  return out;
}

/** Voronoi cells of `seeds`, clipped to the pane. */
function cells(seeds: number[], pane: Pane) {
  const rect = [
    pane.x,
    pane.y,
    pane.x + pane.w,
    pane.y,
    pane.x + pane.w,
    pane.y + pane.h,
    pane.x,
    pane.y + pane.h,
  ];
  const result: number[][] = [];
  const n = seeds.length / 2;
  for (let i = 0; i < n; i++) {
    const sx = seeds[i * 2];
    const sy = seeds[i * 2 + 1];
    let poly = rect;
    for (let j = 0; j < n && poly.length >= 6; j++) {
      if (i === j) continue;
      const tx = seeds[j * 2];
      const ty = seeds[j * 2 + 1];
      const nx = tx - sx;
      const ny = ty - sy;
      poly = clip(poly, nx, ny, nx * ((sx + tx) / 2) + ny * ((sy + ty) / 2));
    }
    if (poly.length >= 6) result.push(poly);
  }
  return result;
}

function centroid(poly: number[]) {
  let x = 0;
  let y = 0;
  const n = poly.length / 2;
  for (let i = 0; i < n; i++) {
    x += poly[i * 2];
    y += poly[i * 2 + 1];
  }
  return { x: x / n, y: y / n };
}

function createShatter(env: Env2D): Sketch2D {
  const pane: Pane = { x: 0, y: 0, w: 0, h: 0 };
  const art = document.createElement('canvas');
  const actx = art.getContext('2d');
  const offsets: number[] = [];
  let shards: Shard[] = [];
  let state: 'whole' | 'falling' | 'returning' = 'whole';
  let stateTime = 0;
  let impact = { x: 0, y: 0, age: 99 };

  // Fixed crack pattern relative to the impact point, so the preview is stable.
  const random = mulberry32(7);
  for (let i = 0; i < SEEDS; i++) {
    const a = random() * TAU;
    const r = 14 + random() ** 1.7 * 320;
    offsets.push(Math.cos(a) * r, Math.sin(a) * r);
  }

  const seedsAt = (x: number, y: number) => {
    const seeds = [x, y];
    for (let i = 0; i < offsets.length; i += 2) seeds.push(x + offsets[i], y + offsets[i + 1]);
    return seeds;
  };

  const inPane = (x: number, y: number) =>
    x >= pane.x && x <= pane.x + pane.w && y >= pane.y && y <= pane.y + pane.h;

  function paint() {
    if (!actx) return;
    const { dpr, colors } = env;
    art.width = Math.max(1, Math.round(pane.w * dpr));
    art.height = Math.max(1, Math.round(pane.h * dpr));
    actx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { w, h } = pane;

    actx.fillStyle = rgba(colors.raised);
    actx.fillRect(0, 0, w, h);
    actx.strokeStyle = rgba(colors.borderStrong);
    actx.strokeRect(0.5, 0.5, w - 1, h - 1);

    // Faint lattice
    actx.fillStyle = rgba(colors.border);
    for (let y = 12; y < h; y += 14) for (let x = 12; x < w; x += 14) actx.fillRect(x, y, 1, 1);

    actx.fillStyle = rgba(colors.fg);
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';
    actx.font = `italic ${Math.min(h * 0.36, w * 0.2)}px ${colors.fontDisplay}`;
    actx.fillText('fragile', w / 2, h * 0.5);

    actx.fillStyle = rgba(colors.muted);
    actx.font = `10px ${colors.fontMono}`;
    actx.textAlign = 'left';
    actx.fillText('HANDLE WITH CARE', 12, 18);
    actx.textAlign = 'right';
    actx.fillText('THIS SIDE UP ↑', w - 12, h - 16);

    actx.strokeStyle = rgba(colors.gold);
    actx.beginPath();
    actx.moveTo(w - 22, 18);
    actx.lineTo(w - 12, 18);
    actx.moveTo(w - 17, 13);
    actx.lineTo(w - 17, 23);
    actx.stroke();
  }

  function breakAt(x: number, y: number) {
    const polys = cells(seedsAt(x, y), pane);
    shards = polys.map((poly, i) => {
      const c = centroid(poly);
      const dx = c.x - x;
      const dy = c.y - y;
      const d = Math.hypot(dx, dy) || 1;
      const force = 420 / (1 + d / 110);
      return {
        poly,
        ox: c.x,
        oy: c.y,
        x: c.x,
        y: c.y,
        a: 0,
        vx: (dx / d) * force + (Math.random() - 0.5) * 60,
        vy: (dy / d) * force - 160 - Math.random() * 120,
        va: (Math.random() - 0.5) * 7,
        accent: i % 7 === 3,
      };
    });
    state = 'falling';
    stateTime = 0;
    impact = { x, y, age: 0 };
  }

  function knock(x: number, y: number) {
    for (const shard of shards) {
      const dx = shard.x - x;
      const dy = shard.y - y;
      const d = Math.hypot(dx, dy) || 1;
      const force = 520 / (1 + d / 90);
      shard.vx += (dx / d) * force;
      shard.vy += (dy / d) * force - 140;
      shard.va += (Math.random() - 0.5) * 6;
    }
    state = 'falling';
    stateTime = 0;
    impact = { x, y, age: 0 };
  }

  function tracePoly(ctx: CanvasRenderingContext2D, poly: number[]) {
    ctx.beginPath();
    ctx.moveTo(poly[0], poly[1]);
    for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
    ctx.closePath();
  }

  return {
    resize() {
      pane.w = env.width * 0.72;
      pane.h = env.height * 0.62;
      pane.x = (env.width - pane.w) / 2;
      pane.y = (env.height - pane.h) / 2;
      shards = [];
      state = 'whole';
      paint();
    },

    restyle: paint,

    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h } = env;

      for (const event of env.events) {
        if (event.type !== 'tap') continue;
        if (state === 'whole') {
          if (inPane(event.x, event.y)) breakAt(event.x, event.y);
        } else {
          knock(event.x, event.y);
        }
      }

      stateTime += dt;
      impact.age += dt;

      if (state === 'falling') {
        for (const shard of shards) {
          shard.vy += GRAVITY * dt;
          shard.x += shard.vx * dt;
          shard.y += shard.vy * dt;
          shard.a += shard.va * dt;
        }
        if (stateTime > FALL_SECONDS) {
          state = 'returning';
          stateTime = 0;
        }
      } else if (state === 'returning') {
        let settled = true;
        for (const shard of shards) {
          shard.vx += ((shard.ox - shard.x) * RETURN_K - shard.vx * RETURN_DAMP) * dt;
          shard.vy += ((shard.oy - shard.y) * RETURN_K - shard.vy * RETURN_DAMP) * dt;
          shard.va += (-shard.a * RETURN_K - shard.va * RETURN_DAMP) * dt;
          shard.x += shard.vx * dt;
          shard.y += shard.vy * dt;
          shard.a += shard.va * dt;
          if (
            Math.abs(shard.x - shard.ox) > 0.3 ||
            Math.abs(shard.y - shard.oy) > 0.3 ||
            Math.abs(shard.a) > 0.002 ||
            Math.abs(shard.vx) + Math.abs(shard.vy) > 4
          ) {
            settled = false;
          }
        }
        if (settled) {
          state = 'whole';
          shards = [];
        }
      }

      ctx.clearRect(0, 0, w, h);

      if (state === 'whole') {
        ctx.drawImage(art, pane.x, pane.y, pane.w, pane.h);

        // Preview where it would crack.
        if (pointer.inside && inPane(pointer.x, pointer.y)) {
          ctx.strokeStyle = rgba(colors.fg, 0.22);
          ctx.lineWidth = 1;
          for (const poly of cells(seedsAt(pointer.x, pointer.y), pane)) {
            tracePoly(ctx, poly);
            ctx.stroke();
          }
          ctx.strokeStyle = rgba(colors.gold);
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 4, 0, TAU);
          ctx.stroke();
        }
      } else {
        for (const shard of shards) {
          ctx.save();
          ctx.translate(shard.x, shard.y);
          ctx.rotate(shard.a);
          ctx.translate(-shard.ox, -shard.oy);
          tracePoly(ctx, shard.poly);
          ctx.save();
          ctx.clip();
          ctx.drawImage(art, pane.x, pane.y, pane.w, pane.h);
          ctx.restore();
          ctx.strokeStyle = shard.accent ? rgba(colors.accent) : rgba(colors.fg, 0.45);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      if (impact.age < 0.6) {
        const t = impact.age / 0.6;
        ctx.strokeStyle = rgba(colors.gold, 1 - t);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(impact.x, impact.y, 6 + t * 50, 0, TAU);
        ctx.stroke();
      }
    },
  };
}

export default function Shatter() {
  const canvasRef = useSketch(createShatter);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A pane of glass labelled fragile that previews its crack lines under the pointer, shatters when tapped, then pulls itself back together."
    />
  );
}

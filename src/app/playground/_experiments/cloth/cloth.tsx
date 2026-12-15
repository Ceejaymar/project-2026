'use client';

import { clamp } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './cloth.module.css';

const COLS = 28;
const ROWS = 19;
const GRAVITY = 980;
const ITERATIONS = 5;
const TEAR_RATIO = 3.4;
const STEP = 1 / 60;
const GRAB_RADIUS = 40;

function createCloth(env: Env2D): Sketch2D {
  const n = COLS * ROWS;
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const ox = new Float32Array(n);
  const oy = new Float32Array(n);
  const pinned = new Uint8Array(n);

  const links: number[] = [];
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const k = j * COLS + i;
      if (i < COLS - 1) links.push(k, k + 1);
      if (j < ROWS - 1) links.push(k, k + COLS);
    }
  }
  const linkCount = links.length / 2;
  const rest = new Float32Array(linkCount);
  const alive = new Uint8Array(linkCount);
  const stretch = new Float32Array(linkCount);

  let grabbed = -1;
  let mend = 0;

  function build() {
    const spacing = Math.min((env.width * 0.74) / (COLS - 1), (env.height * 0.6) / (ROWS - 1));
    const x0 = (env.width - spacing * (COLS - 1)) / 2;
    const y0 = env.height * 0.12;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        x[k] = ox[k] = x0 + i * spacing;
        y[k] = oy[k] = y0 + j * spacing;
        // Pin every third point of the top row for a scalloped hang.
        pinned[k] = j === 0 && (i % 3 === 0 || i === COLS - 1) ? 1 : 0;
      }
    }
    rest.fill(spacing);
    alive.fill(1);
    grabbed = -1;
  }

  return {
    resize: build,

    frame() {
      const { ctx, pointer, colors } = env;
      const dt = STEP;

      for (const event of env.events) {
        if (event.type === 'down') {
          let best = -1;
          let bestDistance = GRAB_RADIUS;
          for (let k = 0; k < n; k++) {
            const d = Math.hypot(x[k] - event.x, y[k] - event.y);
            if (d < bestDistance && !pinned[k]) {
              best = k;
              bestDistance = d;
            }
          }
          grabbed = best;
        } else if (event.type === 'up') {
          grabbed = -1;
        } else if (event.type === 'doubletap') {
          build();
          mend = 1;
        }
      }

      // Verlet integration
      const ruffle = pointer.inside && !pointer.down;
      for (let k = 0; k < n; k++) {
        if (pinned[k]) continue;
        const vx = (x[k] - ox[k]) * 0.99;
        const vy = (y[k] - oy[k]) * 0.99;
        ox[k] = x[k];
        oy[k] = y[k];
        x[k] += vx;
        y[k] += vy + GRAVITY * dt * dt;

        if (ruffle) {
          const dx = x[k] - pointer.x;
          const dy = y[k] - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 60) {
            const f = (1 - d / 60) * 0.35 * dt;
            x[k] += pointer.vx * f;
            y[k] += pointer.vy * f;
          }
        }
      }

      if (grabbed >= 0) {
        x[grabbed] = ox[grabbed] = clamp(pointer.x, 0, env.width);
        y[grabbed] = oy[grabbed] = clamp(pointer.y, 0, env.height);
      }

      // Constraints
      for (let iteration = 0; iteration < ITERATIONS; iteration++) {
        for (let c = 0; c < linkCount; c++) {
          if (!alive[c]) continue;
          const a = links[c * 2];
          const b = links[c * 2 + 1];
          const dx = x[b] - x[a];
          const dy = y[b] - y[a];
          const d = Math.hypot(dx, dy) || 0.0001;
          const ratio = d / rest[c];
          stretch[c] = ratio;
          if (ratio > TEAR_RATIO) {
            alive[c] = 0;
            continue;
          }
          const diff = (d - rest[c]) / d;
          const aFixed = pinned[a] || a === grabbed;
          const bFixed = pinned[b] || b === grabbed;
          if (aFixed && bFixed) continue;
          const share = aFixed || bFixed ? 1 : 0.5;
          if (!aFixed) {
            x[a] += dx * diff * share;
            y[a] += dy * diff * share;
          }
          if (!bFixed) {
            x[b] -= dx * diff * share;
            y[b] -= dy * diff * share;
          }
        }
      }

      for (let k = 0; k < n; k++) {
        x[k] = clamp(x[k], 1, env.width - 1);
        y[k] = clamp(y[k], 1, env.height - 1);
      }

      ctx.clearRect(0, 0, env.width, env.height);
      ctx.lineWidth = 1;

      // Three passes by stretch: relaxed, taut, about to tear.
      const passes: [number, number, string][] = [
        [0, 1.25, rgba(colors.muted, 0.7)],
        [1.25, 2.2, rgba(colors.fg, 0.9)],
        [2.2, Number.POSITIVE_INFINITY, rgba(colors.accent)],
      ];
      for (const [min, max, stroke] of passes) {
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        for (let c = 0; c < linkCount; c++) {
          if (!alive[c] || stretch[c] < min || stretch[c] >= max) continue;
          const a = links[c * 2];
          const b = links[c * 2 + 1];
          ctx.moveTo(x[a], y[a]);
          ctx.lineTo(x[b], y[b]);
        }
        ctx.stroke();
      }

      // Pins
      ctx.fillStyle = rgba(colors.fg);
      for (let i = 0; i < COLS; i++) {
        if (pinned[i]) ctx.fillRect(x[i] - 2, y[i] - 2, 4, 4);
      }

      if (grabbed >= 0) {
        ctx.strokeStyle = rgba(colors.accent);
        ctx.beginPath();
        ctx.arc(x[grabbed], y[grabbed], 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (mend > 0) {
        mend = Math.max(0, mend - dt * 2);
        ctx.strokeStyle = rgba(colors.gold, mend);
        ctx.strokeRect(4, 4, env.width - 8, env.height - 8);
      }
    },
  };
}

export default function Cloth() {
  const canvasRef = useSketch(createCloth);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A hanging sheet of cloth that ruffles under the pointer, stretches when dragged, and tears when pulled hard."
    />
  );
}

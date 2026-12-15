'use client';

import { clamp, damp } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './ridgelines.module.css';

const ROWS = 36;
const POINTS = 96;
const QUAKE_LIFE = 2.2;
const QUAKE_SPEED = 13; // rows per second

type Quake = { x: number; row: number; t: number };

function hash(i: number, j: number) {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number, y: number) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j);
  const b = hash(i + 1, j);
  const c = hash(i, j + 1);
  const d = hash(i + 1, j + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number) {
  return noise(x, y) * 0.6 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.12;
}

function createRidgelines(env: Env2D): Sketch2D {
  let scroll = 0;
  let hill = 0;
  let hillX = 0.5;
  let hillRow = ROWS * 0.6;
  const quakes: Quake[] = [];
  const ys = new Float32Array(POINTS);

  return {
    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h, time, reducedMotion } = env;
      const top = h * 0.18;
      const bottom = h * 0.9;
      const gap = (bottom - top) / (ROWS - 1);
      const amp = gap * 5;
      const margin = w * 0.08;

      for (const event of env.events) {
        if (event.type === 'tap') {
          quakes.push({ x: event.x / w, row: (event.y - top) / gap, t: time });
          if (quakes.length > 4) quakes.shift();
        }
      }
      while (quakes.length && time - quakes[0].t > QUAKE_LIFE) quakes.shift();

      if (!reducedMotion) scroll += dt * 0.55;
      hill = damp(hill, pointer.inside ? 1 : 0, 4, dt);
      if (pointer.inside) {
        hillX = damp(hillX, pointer.x / w, 10, dt);
        hillRow = damp(hillRow, clamp((pointer.y - top) / gap, 0, ROWS - 1), 10, dt);
      }

      ctx.clearRect(0, 0, w, h);
      ctx.lineJoin = 'round';
      const xScale = w / gap; // converts normalised x into row units

      for (let j = 0; j < ROWS; j++) {
        const baseY = top + j * gap;
        let peak = 0;

        for (let p = 0; p < POINTS; p++) {
          const xn = p / (POINTS - 1);
          const centre = Math.exp(-(((xn - 0.5) / 0.22) ** 2)) * 0.85 + 0.15;
          let height = Math.max(0, fbm(xn * 6, (j - scroll) * 0.32) - 0.38) * 1.7 * centre * amp;

          const dx = (xn - hillX) / 0.11;
          const dr = (j - hillRow) / 3.4;
          height += hill * amp * 1.3 * Math.exp(-(dx * dx + dr * dr));

          for (const quake of quakes) {
            const age = time - quake.t;
            const d = Math.hypot((xn - quake.x) * xScale, j - quake.row);
            const front = d - age * QUAKE_SPEED;
            const wave = Math.sin(front * 1.2) * Math.exp(-((front / 2.6) ** 2));
            height += wave * amp * 0.55 * (1 - age / QUAKE_LIFE);
          }

          height = Math.max(-gap * 0.8, height);
          ys[p] = baseY - height;
          peak = Math.max(peak, height);
        }

        ctx.beginPath();
        ctx.moveTo(margin, ys[0]);
        for (let p = 1; p < POINTS; p++) {
          ctx.lineTo(margin + (p / (POINTS - 1)) * (w - margin * 2), ys[p]);
        }
        // Fill beneath the line to hide the rows behind it.
        ctx.lineTo(w - margin, h);
        ctx.lineTo(margin, h);
        ctx.closePath();
        ctx.fillStyle = rgba(colors.surface);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(margin, ys[0]);
        for (let p = 1; p < POINTS; p++) {
          ctx.lineTo(margin + (p / (POINTS - 1)) * (w - margin * 2), ys[p]);
        }
        const depth = j / (ROWS - 1);
        const underCursor = hill > 0.3 && Math.abs(j - hillRow) < 0.5;
        ctx.lineWidth = underCursor ? 1.5 : 1;
        ctx.strokeStyle = underCursor
          ? rgba(colors.accent)
          : rgba(colors.fg, 0.28 + depth * 0.62 + Math.min(0.1, peak / amp));
        ctx.stroke();
      }

      for (const quake of quakes) {
        const age = time - quake.t;
        if (age > 0.5) continue;
        ctx.strokeStyle = rgba(colors.gold, 1 - age / 0.5);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(quake.x * w, top + quake.row * gap, 4 + age * 24, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };
}

export default function Ridgelines() {
  const canvasRef = useSketch(createRidgelines);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="Stacked terrain lines drifting toward the viewer; a peak rises under the pointer and clicks send tremors through the land."
    />
  );
}

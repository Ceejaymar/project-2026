'use client';

import { clamp } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './harp-strings.module.css';

const STRING_COUNT = 13;
const POINTS = 56;
const STEP = 1 / 600;
const MAX_STEPS = 24;
const DAMPING = 1.4;
const VISCOSITY = 40;

type HarpString = {
  x: number;
  u: Float32Array;
  v: Float32Array;
  tension: number;
  glow: number;
};

type Hold = { index: number; at: number; limit: number };

function createHarpStrings(env: Env2D): Sketch2D {
  let strings: HarpString[] = [];
  let top = 0;
  let bottom = 0;
  let hold: Hold | null = null;
  let prevX: number | null = null;

  function shape(string: HarpString, at: number, displacement: number) {
    for (let i = 0; i < POINTS; i++) {
      string.u[i] =
        i <= at ? (displacement * i) / at : (displacement * (POINTS - 1 - i)) / (POINTS - 1 - at);
      string.v[i] = 0;
    }
  }

  return {
    resize() {
      top = env.height * 0.12;
      bottom = env.height * 0.88;
      const gap = env.width / (STRING_COUNT + 1);
      strings = Array.from({ length: STRING_COUNT }, (_, i) => ({
        x: gap * (i + 1),
        u: new Float32Array(POINTS),
        v: new Float32Array(POINTS),
        // Lower strings on the left, like a harp.
        tension: (0.22 + (i / (STRING_COUNT - 1)) * 0.5) / (STEP * STEP),
        glow: 0,
      }));
      hold = null;
      prevX = null;
    },

    frame() {
      const { ctx, dt, pointer, colors } = env;
      const span = bottom - top;
      const inSpan = pointer.inside && pointer.y > top && pointer.y < bottom;

      // Pluck detection: the pointer crossed a string since last frame.
      if (inSpan && prevX !== null && hold === null) {
        for (let s = 0; s < strings.length; s++) {
          const a = prevX - strings[s].x;
          const b = pointer.x - strings[s].x;
          if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) {
            const at = clamp(Math.round(((pointer.y - top) / span) * (POINTS - 1)), 2, POINTS - 3);
            hold = { index: s, at, limit: clamp(8 + Math.abs(pointer.vx) * 0.012, 10, 26) };
            break;
          }
        }
      }
      prevX = pointer.inside ? pointer.x : null;

      if (hold) {
        const string = strings[hold.index];
        const displacement = pointer.x - string.x;
        const clamped = clamp(displacement, -hold.limit, hold.limit);
        shape(string, hold.at, clamped);
        if (!inSpan || Math.abs(displacement) >= hold.limit) {
          string.glow = 1;
          hold = null;
        }
      }

      // Wave equation, fixed timestep so every string stays stable.
      const steps = Math.min(MAX_STEPS, Math.max(1, Math.round(dt / STEP)));
      for (let s = 0; s < strings.length; s++) {
        if (hold && hold.index === s) continue;
        const { u, v, tension } = strings[s];
        for (let step = 0; step < steps; step++) {
          for (let i = 1; i < POINTS - 1; i++) {
            const a =
              tension * (u[i - 1] - 2 * u[i] + u[i + 1]) +
              VISCOSITY * (v[i - 1] - 2 * v[i] + v[i + 1]) -
              DAMPING * v[i];
            v[i] += a * STEP;
          }
          for (let i = 1; i < POINTS - 1; i++) u[i] += v[i] * STEP;
        }
        strings[s].glow *= Math.exp(-2.2 * dt);
      }

      ctx.clearRect(0, 0, env.width, env.height);

      // Bridges
      ctx.strokeStyle = rgba(colors.border);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(strings[0].x - 20, top);
      ctx.lineTo(strings[strings.length - 1].x + 20, top);
      ctx.moveTo(strings[0].x - 20, bottom);
      ctx.lineTo(strings[strings.length - 1].x + 20, bottom);
      ctx.stroke();

      const segment = span / (POINTS - 1);
      for (const string of strings) {
        let amplitude = 0;
        for (let i = 0; i < POINTS; i++) amplitude = Math.max(amplitude, Math.abs(string.u[i]));
        const energy = clamp(amplitude / 10, 0, 1);

        ctx.beginPath();
        ctx.moveTo(string.x + string.u[0], top);
        for (let i = 1; i < POINTS; i++) ctx.lineTo(string.x + string.u[i], top + i * segment);
        ctx.lineWidth = 1 + energy * 0.5;
        ctx.strokeStyle = rgba(colors.muted, 0.5 + energy * 0.5);
        ctx.stroke();
        if (energy > 0.05) {
          ctx.strokeStyle = rgba(colors.fg, energy);
          ctx.stroke();
        }
        if (string.glow > 0.04) {
          ctx.strokeStyle = rgba(colors.accent, string.glow * 0.9);
          ctx.stroke();
        }

        ctx.fillStyle = rgba(colors.muted);
        ctx.fillRect(string.x - 1.5, top - 1.5, 3, 3);
        ctx.fillRect(string.x - 1.5, bottom - 1.5, 3, 3);
      }
    },
  };
}

export default function HarpStrings() {
  const canvasRef = useSketch(createHarpStrings);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A row of strings that bend and vibrate when the pointer sweeps across them."
    />
  );
}

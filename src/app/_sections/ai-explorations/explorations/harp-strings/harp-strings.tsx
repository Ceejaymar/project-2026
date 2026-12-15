'use client';

import { type DialConfig, useDialKit } from 'dialkit';
import { useCallback } from 'react';
import { clamp } from '../_lib/math';
import { rgba } from '../_lib/theme-colors';
import { type Tune, useDialSync, useTuning, useTuningActive } from '../_lib/tuning';
import { type Env2D, type Sketch2D, useSketch } from '../_lib/use-sketch';
import styles from './harp-strings.module.css';

/** Tuning dials. The defaults here are the production values. */
const DIALS = {
  strings: {
    count: [13, 4, 32, 1],
    span: [0.76, 0.3, 0.95, 0.01],
    tension: [1, 0.3, 2.5, 0.05],
  },
  pluck: {
    strength: [1, 0.3, 3, 0.05],
    velocityBoost: [1, 0, 3, 0.05],
  },
  decay: {
    damping: [1.4, 0, 8, 0.1],
    viscosity: [40, 0, 200, 1],
    glowFade: [2.2, 0.3, 8, 0.1],
  },
} satisfies DialConfig;

const POINTS = 56;
const STEP = 1 / 600;
const MAX_STEPS = 24;

type HarpString = {
  x: number;
  u: Float32Array;
  v: Float32Array;
  tension: number;
  glow: number;
};

type Hold = { index: number; at: number; limit: number };

function createHarpStrings(env: Env2D, tune: Tune<typeof DIALS>): Sketch2D {
  let strings: HarpString[] = [];
  let built = { count: 0, span: 0 };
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

  function build() {
    const STRING_COUNT = tune.current.strings.count;
    const { span } = tune.current.strings;
    built = { count: STRING_COUNT, span };
    top = env.height * (0.5 - span / 2);
    bottom = env.height * (0.5 + span / 2);
    const gap = env.width / (STRING_COUNT + 1);
    strings = Array.from({ length: STRING_COUNT }, (_, i) => ({
      x: gap * (i + 1),
      u: new Float32Array(POINTS),
      v: new Float32Array(POINTS),
      // Lower strings on the left, like a harp.
      tension: (0.22 + (i / Math.max(1, STRING_COUNT - 1)) * 0.5) / (STEP * STEP),
      glow: 0,
    }));
    hold = null;
    prevX = null;
  }

  return {
    resize: build,

    frame() {
      const { ctx, dt, pointer, colors } = env;
      const { strings: stringDial, pluck, decay } = tune.current;
      if (stringDial.count !== built.count || stringDial.span !== built.span) build();
      const DAMPING = decay.damping;
      const VISCOSITY = decay.viscosity;
      const tensionScale = stringDial.tension;
      const span = bottom - top;
      const inSpan = pointer.inside && pointer.y > top && pointer.y < bottom;

      // Pluck detection: the pointer crossed a string since last frame.
      if (inSpan && prevX !== null && hold === null) {
        for (let s = 0; s < strings.length; s++) {
          const a = prevX - strings[s].x;
          const b = pointer.x - strings[s].x;
          if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) {
            const at = clamp(Math.round(((pointer.y - top) / span) * (POINTS - 1)), 2, POINTS - 3);
            const limit = 8 + Math.abs(pointer.vx) * 0.012 * pluck.velocityBoost;
            hold = { index: s, at, limit: clamp(limit, 10, 26) * pluck.strength };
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
              tension * tensionScale * (u[i - 1] - 2 * u[i] + u[i + 1]) +
              VISCOSITY * (v[i - 1] - 2 * v[i] + v[i + 1]) -
              DAMPING * v[i];
            v[i] += a * STEP;
          }
          for (let i = 1; i < POINTS - 1; i++) u[i] += v[i] * STEP;
        }
        strings[s].glow *= Math.exp(-decay.glowFade * dt);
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

function HarpStringsDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Harp', DIALS, { id: 'harp-strings' });
  useDialSync(tune, values);
  return null;
}

export default function HarpStrings() {
  const tune = useTuning(DIALS);
  const tuning = useTuningActive('harp-strings');
  const factory = useCallback((env: Env2D) => createHarpStrings(env, tune), [tune]);
  const canvasRef = useSketch(factory);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="A row of strings that bend and vibrate when the pointer sweeps across them."
      />
      {process.env.NODE_ENV === 'development' && tuning && <HarpStringsDials tune={tune} />}
    </>
  );
}

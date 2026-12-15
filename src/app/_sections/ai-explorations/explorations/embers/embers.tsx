'use client';

import type { DialConfig } from 'dialkit';
import dynamic from 'next/dynamic';
import { useCallback, useId } from 'react';
import { clamp, damp } from '../_lib/math';
import { rgba } from '../_lib/theme-colors';
import { type Tune, useTuning, useTuningActive } from '../_lib/tuning';
import { type Env2D, type Sketch2D, useSketch } from '../_lib/use-sketch';
import styles from './embers.module.css';

/** Tuning dials. The defaults here are the production values. */
export const DIALS = {
  fire: {
    width: [0.42, 0.1, 0.9, 0.01],
    height: [1, 0.4, 2.5, 0.05],
    turbulence: [1.6, 0, 5, 0.05],
    speed: [30, 8, 60, 1],
  },
  type: {
    fontSize: [12, 8, 28, 1],
  },
  wind: {
    strength: [0.8, 0, 3, 0.05],
    response: [3, 0.5, 12, 0.1],
  },
  stoke: {
    heat: [0.35, 0, 1, 0.01],
    roar: [0.7, 0, 1.5, 0.05],
  },
  sparks: {
    count: [24, 0, 120, 1],
    rate: [0.25, 0, 1, 0.01],
  },
} satisfies DialConfig;

/** The panel and DialKit itself load only when someone opens this tile's controls. */
const EmbersDials = dynamic(() => import('./embers-dials'), { ssr: false });

const RAMP = " .'`:-~=+*x%#@";

type Spark = { x: number; y: number; vx: number; vy: number; life: number };

function createEmbers(env: Env2D, tune: Tune<typeof DIALS>): Sketch2D {
  let FONT_SIZE = 12;
  let LINE = 12;
  let cols = 0;
  let rows = 0;
  let cellW = 7;
  let heat = new Float32Array(0);
  let clock = 0;
  let wind = 0;
  let stoke = 0;
  const sparks: Spark[] = [];
  const bins: number[][] = [[], [], [], []];

  function measure() {
    const { ctx, colors } = env;
    ctx.font = `${FONT_SIZE}px ${colors.fontMono}`;
    cellW = Math.ceil(ctx.measureText('M').width) + 1;
  }

  function rebuild() {
    FONT_SIZE = tune.current.type.fontSize;
    LINE = FONT_SIZE;
    measure();
    cols = Math.max(1, Math.floor(env.width / cellW));
    rows = Math.max(4, Math.floor(env.height / LINE));
    heat = new Float32Array(cols * rows);
  }

  function update() {
    const { fire, stoke: stokeDial } = tune.current;
    const base = fire.width + stoke * 0.2;
    const left = Math.floor(cols * (0.5 - base / 2));
    const right = Math.ceil(cols * (0.5 + base / 2));
    for (const y of [rows - 1, rows - 2]) {
      for (let x = 0; x < cols; x++) {
        const inside = x >= left && x <= right;
        const edge = Math.min(x - left, right - x) / 4;
        heat[y * cols + x] = inside
          ? Math.min(1, 0.7 + Math.random() * 0.3 + stoke * 0.25) * Math.min(1, edge + 0.4)
          : 0;
      }
    }

    // Each cell takes its heat from just below, shifted by the wind, minus an uneven
    // amount of cooling. The uneven cooling is what tears the sheet into tongues.
    const cooling = (2.1 - stoke * stokeDial.roar) / rows / fire.height;
    for (let y = 0; y < rows - 2; y++) {
      for (let x = 0; x < cols; x++) {
        const shift = Math.round(wind + (Math.random() - 0.5) * fire.turbulence);
        const sx = clamp(x - shift, 1, cols - 2);
        const below = (y + 1) * cols;
        const side = Math.random() < 0.5 ? -1 : 1;
        const average =
          heat[below + sx] * 0.5 + heat[below + sx + side] * 0.25 + heat[below + cols + sx] * 0.25;
        const chill = Math.random();
        heat[y * cols + x] = Math.max(0, average * 1.01 - cooling * chill * chill * 2.6);
      }
    }
  }

  return {
    resize: rebuild,
    restyle: rebuild,

    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h, reducedMotion } = env;
      const { fire, type, wind: windDial, stoke: stokeDial, sparks: sparkDial } = tune.current;
      if (type.fontSize !== FONT_SIZE) rebuild();
      const TICK = 1 / fire.speed;

      // The cursor is a breeze: flames lean away from it.
      const target = pointer.inside
        ? clamp((w / 2 - pointer.x) / (w * 0.3), -1, 1) * windDial.strength +
          clamp(pointer.vx * 0.002, -1, 1)
        : 0;
      wind = damp(wind, target, windDial.response, dt);
      // Holding Space or Enter on the focused canvas stokes like holding the pointer down.
      const keyHeld = env.keys.has(' ') || env.keys.has('Enter');
      const stoking = pointer.down || keyHeld;
      stoke = damp(stoke, stoking ? 1 : 0, stoking ? 2 : 1, dt);

      if (stoking) {
        // The keyboard has no position, so it stokes the base of the fire.
        const cx = pointer.down ? Math.floor(pointer.x / cellW) : Math.floor(cols / 2);
        const cy = pointer.down ? Math.floor(pointer.y / LINE) : rows - 4;
        for (let y = cy - 1; y <= cy + 1; y++) {
          for (let x = cx - 2; x <= cx + 2; x++) {
            if (x < 0 || x >= cols || y < 0 || y >= rows) continue;
            heat[y * cols + x] = Math.min(1.1, heat[y * cols + x] + stokeDial.heat);
          }
        }
      }

      clock += dt * (reducedMotion ? 0.5 : 1);
      while (clock > TICK) {
        clock -= TICK;
        update();
        if (sparks.length < sparkDial.count && Math.random() < sparkDial.rate + stoke * 0.5) {
          sparks.push({
            x: w / 2 + (Math.random() - 0.5) * w * 0.3,
            y: h - LINE * 3,
            vx: (Math.random() - 0.5) * 30,
            vy: -60 - Math.random() * 80,
            life: 1,
          });
        }
      }

      ctx.clearRect(0, 0, w, h);
      ctx.font = `${FONT_SIZE}px ${colors.fontMono}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      for (const bin of bins) bin.length = 0;
      for (let k = 0; k < heat.length; k++) {
        const value = heat[k];
        if (value < 0.05) continue;
        bins[value > 0.86 ? 3 : value > 0.6 ? 2 : value > 0.3 ? 1 : 0].push(k);
      }

      const fills = [
        rgba(colors.muted, 0.55),
        rgba(colors.secondary),
        rgba(colors.fg),
        rgba(colors.gold),
      ];
      const last = RAMP.length - 1;
      for (let b = 0; b < bins.length; b++) {
        ctx.fillStyle = fills[b];
        for (const k of bins[b]) {
          const char = RAMP[Math.min(last, Math.floor(heat[k] * last))];
          if (char === ' ') continue;
          ctx.fillText(char, (k % cols) * cellW, Math.floor(k / cols) * LINE);
        }
      }

      ctx.fillStyle = rgba(colors.accent);
      for (let s = sparks.length - 1; s >= 0; s--) {
        const spark = sparks[s];
        spark.vx += wind * 40 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        spark.life -= dt * 0.7;
        if (spark.life <= 0 || spark.y < 0) {
          sparks.splice(s, 1);
          continue;
        }
        ctx.globalAlpha = spark.life;
        ctx.fillText('·', spark.x, spark.y);
      }
      ctx.globalAlpha = 1;
    },
  };
}

export default function Embers() {
  const tune = useTuning(DIALS);
  const tuning = useTuningActive('embers');
  const factory = useCallback((env: Env2D) => createEmbers(env, tune), [tune]);
  const canvasRef = useSketch(factory);
  const descriptionId = useId();

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: the canvas itself is the control; a wrapping button would steal its pointer input. */}
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="button"
        tabIndex={0}
        aria-label="Stoke the fire"
        aria-describedby={descriptionId}
      />
      <span id={descriptionId} className="visually-hidden">
        A fire drawn in text characters that leans away from the pointer. Hold Space or Enter, or
        press and hold, to make it roar.
      </span>
      {tuning && <EmbersDials tune={tune} />}
    </>
  );
}

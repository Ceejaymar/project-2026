'use client';

import { type DialConfig, useDialKit } from 'dialkit';
import { useCallback } from 'react';
import { rgba } from '../_lib/theme-colors';
import { type Tune, useDialSync, useTuning, useTuningActive } from '../_lib/tuning';
import { type Env2D, type Sketch2D, useSketch } from '../_lib/use-sketch';
import styles from './ripple-grid.module.css';

/** Tuning dials. The defaults here are the production values. */
const DIALS = {
  grid: {
    gap: [18, 10, 40, 1],
    dotSize: [1.5, 0.5, 5, 0.1],
  },
  hover: {
    radius: [90, 20, 240, 1],
    force: [2400, 0, 8000, 50],
  },
  wave: {
    speed: [420, 100, 1200, 10],
    width: [46, 10, 150, 1],
    life: [1.7, 0.4, 4, 0.05],
    force: [3400, 0, 10000, 50],
  },
  spring: {
    stiffness: [170, 20, 500, 1],
    damping: [11, 1, 40, 0.5],
  },
} satisfies DialConfig;

type Wave = { x: number; y: number; age: number };

function createRippleGrid(env: Env2D, tune: Tune<typeof DIALS>): Sketch2D {
  let count = 0;
  let builtGap = 0;
  let restX = new Float32Array(0);
  let restY = new Float32Array(0);
  let offX = new Float32Array(0);
  let offY = new Float32Array(0);
  let velX = new Float32Array(0);
  let velY = new Float32Array(0);
  let glow = new Float32Array(0);
  const waves: Wave[] = [];
  const bins: number[][] = [[], [], []];

  function build() {
    const GAP = tune.current.grid.gap;
    builtGap = GAP;
    const cols = Math.floor(env.width / GAP);
    const rows = Math.floor(env.height / GAP);
    const ox = (env.width - (cols - 1) * GAP) / 2;
    const oy = (env.height - (rows - 1) * GAP) / 2;
    count = cols * rows;
    restX = new Float32Array(count);
    restY = new Float32Array(count);
    offX = new Float32Array(count);
    offY = new Float32Array(count);
    velX = new Float32Array(count);
    velY = new Float32Array(count);
    glow = new Float32Array(count);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        restX[k] = ox + i * GAP;
        restY[k] = oy + j * GAP;
      }
    }
  }

  return {
    resize: build,

    frame() {
      const { ctx, dt, pointer, colors } = env;
      const { grid, hover, wave: waveDial, spring } = tune.current;
      if (grid.gap !== builtGap) build();
      const HOVER_RADIUS = hover.radius;
      const WAVE_SPEED = waveDial.speed;
      const WAVE_WIDTH = waveDial.width;
      const WAVE_LIFE = waveDial.life;
      const STIFFNESS = spring.stiffness;
      const DAMPING = spring.damping;

      for (const event of env.events) {
        if (event.type === 'down') {
          waves.push({ x: event.x, y: event.y, age: 0 });
          if (waves.length > 6) waves.shift();
        }
      }
      for (const wave of waves) wave.age += dt;
      while (waves.length && waves[0].age > WAVE_LIFE) waves.shift();

      ctx.clearRect(0, 0, env.width, env.height);
      for (const bin of bins) bin.length = 0;

      const glowDecay = Math.exp(-3 * dt);

      for (let i = 0; i < count; i++) {
        let fx = -STIFFNESS * offX[i] - DAMPING * velX[i];
        let fy = -STIFFNESS * offY[i] - DAMPING * velY[i];

        if (pointer.inside) {
          const dx = restX[i] - pointer.x;
          const dy = restY[i] - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < HOVER_RADIUS * HOVER_RADIUS) {
            const d = Math.sqrt(d2) || 1;
            const f = 1 - d / HOVER_RADIUS;
            const push = f * f * hover.force;
            fx += (dx / d) * push;
            fy += (dy / d) * push;
          }
        }

        for (const wave of waves) {
          const dx = restX[i] - wave.x;
          const dy = restY[i] - wave.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const delta = Math.abs(d - wave.age * WAVE_SPEED);
          if (delta < WAVE_WIDTH) {
            const strength = (1 - delta / WAVE_WIDTH) * (1 - wave.age / WAVE_LIFE);
            const impulse = strength * waveDial.force;
            fx += (dx / d) * impulse;
            fy += (dy / d) * impulse;
            if (strength > glow[i]) glow[i] = strength;
          }
        }

        velX[i] += fx * dt;
        velY[i] += fy * dt;
        offX[i] += velX[i] * dt;
        offY[i] += velY[i] * dt;
        glow[i] *= glowDecay;

        const energy = Math.min(1, Math.hypot(offX[i], offY[i]) / 14);
        const bin = glow[i] > 0.35 ? 2 : energy > 0.22 ? 1 : 0;
        bins[bin].push(i);
      }

      const fills = [rgba(colors.muted, 0.55), rgba(colors.fg), rgba(colors.accent)];
      for (let b = 0; b < bins.length; b++) {
        ctx.fillStyle = fills[b];
        for (const i of bins[b]) {
          const energy = Math.min(1, Math.hypot(offX[i], offY[i]) / 14);
          const size = grid.dotSize + energy * 1.8 + glow[i] * 1.4;
          ctx.fillRect(restX[i] + offX[i] - size / 2, restY[i] + offY[i] - size / 2, size, size);
        }
      }

      // Impact marks
      ctx.strokeStyle = rgba(colors.gold);
      ctx.lineWidth = 1;
      for (const wave of waves) {
        const alpha = Math.max(0, 1 - wave.age / 0.6);
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha;
        const s = 5 + wave.age * 10;
        ctx.beginPath();
        ctx.moveTo(wave.x - s, wave.y);
        ctx.lineTo(wave.x + s, wave.y);
        ctx.moveTo(wave.x, wave.y - s);
        ctx.lineTo(wave.x, wave.y + s);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
}

function RippleGridDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Ripple Grid', DIALS, { id: 'ripple-grid' });
  useDialSync(tune, values);
  return null;
}

export default function RippleGrid() {
  const tune = useTuning(DIALS);
  const tuning = useTuningActive('ripple-grid');
  const factory = useCallback((env: Env2D) => createRippleGrid(env, tune), [tune]);
  const canvasRef = useSketch(factory);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="A grid of dots that parts around the pointer and ripples outward when pressed."
      />
      {process.env.NODE_ENV === 'development' && tuning && <RippleGridDials tune={tune} />}
    </>
  );
}

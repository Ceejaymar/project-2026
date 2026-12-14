'use client';

import { clamp, wrapAngle } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './field-needles.module.css';

const GAP = 24;
const LENGTH = 10;
const MAX_POLES = 6;
const LEVELS = 4;

type Pole = { x: number; y: number; charge: 1 | -1; age: number };

function createFieldNeedles(env: Env2D): Sketch2D {
  let count = 0;
  let px = new Float32Array(0);
  let py = new Float32Array(0);
  let angle = new Float32Array(0);
  let spin = new Float32Array(0);
  let strength = new Float32Array(0);
  const poles: Pole[] = [];
  let nextCharge: 1 | -1 = 1;

  return {
    resize() {
      const cols = Math.floor(env.width / GAP);
      const rows = Math.floor(env.height / GAP);
      const ox = (env.width - (cols - 1) * GAP) / 2;
      const oy = (env.height - (rows - 1) * GAP) / 2;
      count = cols * rows;
      px = new Float32Array(count);
      py = new Float32Array(count);
      angle = new Float32Array(count);
      spin = new Float32Array(count);
      strength = new Float32Array(count);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          px[k] = ox + i * GAP;
          py[k] = oy + j * GAP;
          angle[k] = (i + j) * 0.3;
        }
      }
      // Drop pole positions that no longer fit.
      for (let i = poles.length - 1; i >= 0; i--) {
        if (poles[i].x > env.width || poles[i].y > env.height) poles.splice(i, 1);
      }
    },

    frame() {
      const { ctx, dt, pointer, colors, time, reducedMotion } = env;

      for (const event of env.events) {
        if (event.type !== 'tap') continue;
        const hit = poles.findIndex((pole) => Math.hypot(pole.x - event.x, pole.y - event.y) < 16);
        if (hit >= 0) {
          poles.splice(hit, 1);
        } else {
          poles.push({ x: event.x, y: event.y, charge: nextCharge, age: 0 });
          nextCharge = nextCharge === 1 ? -1 : 1;
          if (poles.length > MAX_POLES) poles.shift();
        }
      }
      for (const pole of poles) pole.age += dt;

      const hasSources = poles.length > 0 || pointer.inside;
      const ambientT = reducedMotion ? 0 : time;

      for (let i = 0; i < count; i++) {
        let fx = 0;
        let fy = 0;

        for (const pole of poles) {
          const dx = px[i] - pole.x;
          const dy = py[i] - pole.y;
          const d2 = dx * dx + dy * dy + 120;
          fx += (pole.charge * dx) / d2;
          fy += (pole.charge * dy) / d2;
        }
        if (pointer.inside) {
          // The cursor attracts: needles point at it.
          const dx = px[i] - pointer.x;
          const dy = py[i] - pointer.y;
          const d2 = dx * dx + dy * dy + 120;
          fx -= (1.6 * dx) / d2;
          fy -= (1.6 * dy) / d2;
        }

        let target: number;
        if (hasSources) {
          target = Math.atan2(fy, fx);
          strength[i] = clamp(Math.hypot(fx, fy) * 55, 0.08, 1);
        } else {
          target =
            Math.sin(px[i] * 0.011 + ambientT * 0.35) * 1.4 +
            Math.cos(py[i] * 0.013 - ambientT * 0.25) * 1.4;
          strength[i] = 0.18;
        }

        const diff = wrapAngle(target - angle[i]);
        spin[i] += (diff * 95 - spin[i] * 9) * dt;
        angle[i] += spin[i] * dt;
      }

      ctx.clearRect(0, 0, env.width, env.height);
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.25;

      // Tails, one muted path.
      ctx.strokeStyle = rgba(colors.muted, 0.45);
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const c = Math.cos(angle[i]) * (LENGTH / 2);
        const s = Math.sin(angle[i]) * (LENGTH / 2);
        ctx.moveTo(px[i], py[i]);
        ctx.lineTo(px[i] - c, py[i] - s);
      }
      ctx.stroke();

      // Heads, batched by strength.
      for (let level = 0; level < LEVELS; level++) {
        ctx.strokeStyle = rgba(colors.fg, 0.25 + (level / (LEVELS - 1)) * 0.75);
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (Math.min(LEVELS - 1, Math.floor(strength[i] * LEVELS)) !== level) continue;
          ctx.moveTo(px[i], py[i]);
          ctx.lineTo(
            px[i] + Math.cos(angle[i]) * (LENGTH / 2),
            py[i] + Math.sin(angle[i]) * (LENGTH / 2),
          );
        }
        ctx.stroke();
      }

      // Poles
      for (const pole of poles) {
        const grow = Math.min(1, pole.age * 6);
        const r = 7 * (1 - (1 - grow) ** 3);
        const color = pole.charge === 1 ? colors.accent : colors.gold;
        ctx.fillStyle = rgba(colors.surface);
        ctx.strokeStyle = rgba(color);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pole.x, pole.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(pole.x - r * 0.45, pole.y);
        ctx.lineTo(pole.x + r * 0.45, pole.y);
        if (pole.charge === 1) {
          ctx.moveTo(pole.x, pole.y - r * 0.45);
          ctx.lineTo(pole.x, pole.y + r * 0.45);
        }
        ctx.stroke();
      }

      if (pointer.inside) {
        ctx.strokeStyle = rgba(colors.fg, 0.5);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };
}

export default function FieldNeedles() {
  const canvasRef = useSketch(createFieldNeedles);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A field of compass needles that turn toward the pointer and toward magnetic poles you place."
    />
  );
}

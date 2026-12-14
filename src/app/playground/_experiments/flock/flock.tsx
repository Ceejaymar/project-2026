'use client';

import { clamp } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './flock.module.css';

const VIEW = 42;
const PERSONAL = 15;
const FLEE_RADIUS = 95;
const LURE_LIFE = 5;

type Lure = { x: number; y: number; life: number };

function createFlock(env: Env2D): Sketch2D {
  let count = 0;
  let x = new Float32Array(0);
  let y = new Float32Array(0);
  let vx = new Float32Array(0);
  let vy = new Float32Array(0);
  let accent = new Uint8Array(0);
  let lure: Lure | null = null;

  return {
    resize() {
      count = clamp(Math.round((env.width * env.height) / 1700), 80, 220);
      x = new Float32Array(count);
      y = new Float32Array(count);
      vx = new Float32Array(count);
      vy = new Float32Array(count);
      accent = new Uint8Array(count);
      for (let i = 0; i < count; i++) {
        x[i] = Math.random() * env.width;
        y[i] = Math.random() * env.height;
        const a = Math.random() * Math.PI * 2;
        vx[i] = Math.cos(a) * 60;
        vy[i] = Math.sin(a) * 60;
        accent[i] = i % 17 === 0 ? 1 : 0;
      }
      env.ctx.clearRect(0, 0, env.width, env.height);
    },

    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h, reducedMotion } = env;
      const maxSpeed = reducedMotion ? 50 : 120;
      const minSpeed = reducedMotion ? 20 : 45;

      for (const event of env.events) {
        if (event.type === 'tap') lure = { x: event.x, y: event.y, life: LURE_LIFE };
      }
      if (pointer.down && pointer.dragged) lure = { x: pointer.x, y: pointer.y, life: LURE_LIFE };
      if (lure) {
        lure.life -= dt;
        if (lure.life <= 0) lure = null;
      }

      for (let i = 0; i < count; i++) {
        let cx = 0;
        let cy = 0;
        let ax = 0;
        let ay = 0;
        let sx = 0;
        let sy = 0;
        let neighbors = 0;

        for (let j = 0; j < count; j++) {
          if (i === j) continue;
          const dx = x[j] - x[i];
          const dy = y[j] - y[i];
          const d2 = dx * dx + dy * dy;
          if (d2 > VIEW * VIEW) continue;
          neighbors++;
          cx += x[j];
          cy += y[j];
          ax += vx[j];
          ay += vy[j];
          if (d2 < PERSONAL * PERSONAL) {
            const inv = 1 / (d2 + 1);
            sx -= dx * inv;
            sy -= dy * inv;
          }
        }

        let fx = 0;
        let fy = 0;
        if (neighbors > 0) {
          fx += (cx / neighbors - x[i]) * 1.1 + (ax / neighbors - vx[i]) * 1.6;
          fy += (cy / neighbors - y[i]) * 1.1 + (ay / neighbors - vy[i]) * 1.6;
        }
        fx += sx * 2600;
        fy += sy * 2600;

        if (pointer.inside && !pointer.down) {
          const dx = x[i] - pointer.x;
          const dy = y[i] - pointer.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < FLEE_RADIUS) {
            const f = (1 - d / FLEE_RADIUS) * 1600;
            fx += (dx / d) * f;
            fy += (dy / d) * f;
          }
        }

        if (lure) {
          const dx = lure.x - x[i];
          const dy = lure.y - y[i];
          const d = Math.hypot(dx, dy) || 1;
          const pull = Math.min(1, lure.life) * 140;
          // Pull in and swirl around the lure.
          fx += (dx / d) * pull - (dy / d) * pull * 0.6;
          fy += (dy / d) * pull + (dx / d) * pull * 0.6;
        }

        vx[i] += fx * dt;
        vy[i] += fy * dt;
        const speed = Math.hypot(vx[i], vy[i]) || 1;
        const limited = clamp(speed, minSpeed, maxSpeed);
        vx[i] *= limited / speed;
        vy[i] *= limited / speed;
      }

      for (let i = 0; i < count; i++) {
        x[i] += vx[i] * dt;
        y[i] += vy[i] * dt;
        if (x[i] < -10) x[i] += w + 20;
        else if (x[i] > w + 10) x[i] -= w + 20;
        if (y[i] < -10) y[i] += h + 20;
        else if (y[i] > h + 10) y[i] -= h + 20;
      }

      // Fade the previous frame for short trails.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';

      ctx.lineCap = 'round';
      ctx.lineWidth = 1.5;
      for (const kind of [0, 1]) {
        ctx.strokeStyle = kind ? rgba(colors.accent) : rgba(colors.fg, 0.75);
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (accent[i] !== kind) continue;
          const speed = Math.hypot(vx[i], vy[i]) || 1;
          const len = 7 / speed;
          ctx.moveTo(x[i] - vx[i] * len, y[i] - vy[i] * len);
          ctx.lineTo(x[i], y[i]);
        }
        ctx.stroke();
      }

      if (lure) {
        const alpha = Math.min(1, lure.life);
        ctx.strokeStyle = rgba(colors.gold, alpha);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lure.x, lure.y, 5 + (1 - lure.life / LURE_LIFE) * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };
}

export default function Flock() {
  const canvasRef = useSketch(createFlock);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A flock of small marks that scatters away from the pointer and swirls around a lure when you tap."
    />
  );
}

'use client';

import { TAU } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './pendulum-wave.module.css';

const COUNT = 16;
/** Every pendulum lines up again after this many seconds. */
const CYCLE = 40;
const BASE_SWINGS = 30;
const TRAIL = 14;
const SCRUB = 0.025; // seconds per pixel dragged

function createPendulumWave(env: Env2D): Sketch2D {
  let clock = 0;
  let release = 0;
  let lastDragX = 0;
  const trailX = new Float32Array(COUNT * TRAIL);
  let trailHead = 0;

  return {
    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h } = env;

      for (const event of env.events) {
        if (event.type === 'down') lastDragX = event.x;
        if (event.type === 'tap') {
          clock = 0;
          release = 1;
        }
      }

      if (pointer.down && pointer.dragged) {
        clock = Math.max(0, clock + (pointer.x - lastDragX) * SCRUB);
        lastDragX = pointer.x;
      } else {
        clock += dt;
      }
      release = Math.max(0, release - dt * 3);

      const cx = w / 2;
      const pivotY = h * 0.08;
      const amplitude = w * 0.36;
      const firstY = h * 0.26;
      const lastY = h * 0.9;

      const bobs: { x: number; y: number }[] = [];
      for (let i = 0; i < COUNT; i++) {
        const swings = BASE_SWINGS + i;
        const phase = (TAU * swings * clock) / CYCLE;
        bobs.push({
          x: cx + amplitude * Math.cos(phase),
          y: firstY + ((lastY - firstY) * i) / (COUNT - 1),
        });
        trailX[i * TRAIL + trailHead] = bobs[i].x;
      }
      trailHead = (trailHead + 1) % TRAIL;

      let nearest = -1;
      if (pointer.inside) {
        let best = 28;
        bobs.forEach((bob, i) => {
          const d = Math.abs(bob.y - pointer.y);
          if (d < best) {
            best = d;
            nearest = i;
          }
        });
      }

      ctx.clearRect(0, 0, w, h);

      // Centre line
      ctx.strokeStyle = rgba(colors.border);
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, pivotY);
      ctx.lineTo(cx, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Strings
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(colors.muted, 0.28);
      ctx.beginPath();
      for (const bob of bobs) {
        ctx.moveTo(cx, pivotY);
        ctx.lineTo(bob.x, bob.y);
      }
      ctx.stroke();

      // Trails
      ctx.fillStyle = rgba(colors.muted, 0.18);
      for (let i = 0; i < COUNT; i++) {
        for (let t = 0; t < TRAIL; t++) {
          ctx.fillRect(trailX[i * TRAIL + t] - 0.5, bobs[i].y - 0.5, 1, 1);
        }
      }

      // Bobs
      for (let i = 0; i < COUNT; i++) {
        const bob = bobs[i];
        const isNear = i === nearest;
        const color = isNear ? colors.accent : i === 0 ? colors.gold : colors.fg;
        if (isNear) {
          ctx.strokeStyle = rgba(colors.accent, 0.6);
          ctx.beginPath();
          ctx.moveTo(cx, pivotY);
          ctx.lineTo(bob.x, bob.y);
          ctx.stroke();
        }
        ctx.fillStyle = rgba(colors.surface);
        ctx.strokeStyle = rgba(color);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(bob.x, bob.y, 5.5 + release * 3, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }

      // Pivot
      ctx.fillStyle = rgba(colors.fg);
      ctx.fillRect(cx - 2, pivotY - 2, 4, 4);

      // Readout
      ctx.fillStyle = rgba(colors.muted);
      ctx.font = `11px ${colors.fontMono}`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillText(`t ${(clock % CYCLE).toFixed(1).padStart(4, '0')}s`, 12, h - 12);
      ctx.textAlign = 'right';
      ctx.fillText(`realigns every ${CYCLE}s`, w - 12, h - 12);
    },
  };
}

export default function PendulumWave() {
  const canvasRef = useSketch(createPendulumWave);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="Sixteen pendulums of different lengths drifting in and out of phase, seen end on."
    />
  );
}

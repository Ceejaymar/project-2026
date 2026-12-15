'use client';

import { damp } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './warp.module.css';

const COUNT = 460;
const DEPTH_BINS = 4;
const NEAR = 0.04;

function createWarp(env: Env2D): Sketch2D {
  const x = new Float32Array(COUNT);
  const y = new Float32Array(COUNT);
  const z = new Float32Array(COUNT);
  const kind = new Uint8Array(COUNT);
  let speed = 0.12;
  let vpx = 0;
  let vpy = 0;
  let centered = false;

  const spawn = (i: number, depth: number) => {
    x[i] = (Math.random() - 0.5) * 2.4;
    y[i] = (Math.random() - 0.5) * 2.4;
    z[i] = depth;
  };

  for (let i = 0; i < COUNT; i++) {
    spawn(i, NEAR + Math.random() * (1 - NEAR));
    const r = Math.random();
    kind[i] = r < 0.04 ? 1 : r < 0.07 ? 2 : 0;
  }

  return {
    resize() {
      if (!centered) {
        vpx = env.width / 2;
        vpy = env.height / 2;
        centered = true;
      }
    },

    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h, reducedMotion } = env;

      const cruise = reducedMotion ? 0.04 : 0.12;
      const boost = reducedMotion ? 0.6 : 2.8;
      speed = damp(speed, pointer.down ? boost : cruise, pointer.down ? 1.6 : 2.4, dt);

      const targetX = pointer.inside ? w / 2 + (pointer.x - w / 2) * 0.6 : w / 2;
      const targetY = pointer.inside ? h / 2 + (pointer.y - h / 2) * 0.6 : h / 2;
      vpx = damp(vpx, targetX, 3, dt);
      vpy = damp(vpy, targetY, 3, dt);

      const focal = Math.min(w, h) * 0.55;
      const travel = speed * dt * 0.5;

      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';

      for (let pass = 0; pass < 3; pass++) {
        const base = pass === 1 ? colors.accent : pass === 2 ? colors.gold : colors.fg;
        for (let bin = 0; bin < DEPTH_BINS; bin++) {
          const nearness = (bin + 1) / DEPTH_BINS;
          ctx.strokeStyle = rgba(base, 0.15 + nearness * 0.85);
          ctx.lineWidth = 0.6 + nearness * 1.4;
          ctx.beginPath();
          for (let i = 0; i < COUNT; i++) {
            if (kind[i] !== pass) continue;
            const prevZ = z[i];
            const nextZ = prevZ - travel;
            if (Math.min(DEPTH_BINS - 1, Math.floor((1 - prevZ) * DEPTH_BINS)) !== bin) continue;

            const x0 = vpx + (x[i] / prevZ) * focal;
            const y0 = vpy + (y[i] / prevZ) * focal;
            const x1 = vpx + (x[i] / Math.max(nextZ, NEAR)) * focal;
            const y1 = vpy + (y[i] / Math.max(nextZ, NEAR)) * focal;
            ctx.moveTo(x0, y0);
            // Keep slow stars visible as dots.
            if (Math.abs(x1 - x0) + Math.abs(y1 - y0) < 1) ctx.lineTo(x0 + 0.5, y0 + 0.5);
            else ctx.lineTo(x1, y1);
          }
          ctx.stroke();
        }
      }

      for (let i = 0; i < COUNT; i++) {
        z[i] -= travel;
        const sx = vpx + (x[i] / z[i]) * focal;
        const sy = vpy + (y[i] / z[i]) * focal;
        if (z[i] <= NEAR || sx < -50 || sx > w + 50 || sy < -50 || sy > h + 50) spawn(i, 1);
      }

      ctx.fillStyle = rgba(colors.muted);
      ctx.font = `11px ${colors.fontMono}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`warp ${(speed * 3.6).toFixed(2)}`, 12, h - 12);
    },
  };
}

export default function Warp() {
  const canvasRef = useSketch(createWarp);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A starfield drifting toward the viewer that stretches into streaks while you hold."
    />
  );
}

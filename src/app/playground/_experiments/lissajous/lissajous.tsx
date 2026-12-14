'use client';

import { clamp, damp, TAU } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './lissajous.module.css';

const MIN_RATIO = 1;
const MAX_RATIO = 6;
const SNAP = 0.16;
const SAMPLES = 1400;

/** Pull values close to a whole number onto it, so clean figures are easy to find. */
function snap(value: number) {
  const nearest = Math.round(value);
  return Math.abs(value - nearest) < SNAP ? nearest : value;
}

function createLissajous(env: Env2D): Sketch2D {
  let a = 3;
  let b = 2;
  let phase = 0;
  let locked = false;
  let targetA = 3;
  let targetB = 2;
  let lockFlash = 0;

  return {
    resize() {
      env.ctx.clearRect(0, 0, env.width, env.height);
    },

    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h, reducedMotion } = env;

      for (const event of env.events) {
        if (event.type === 'tap') {
          locked = !locked;
          lockFlash = 1;
        }
      }
      lockFlash = Math.max(0, lockFlash - dt * 2);

      if (!locked) {
        if (pointer.inside) {
          targetA = snap(MIN_RATIO + (MAX_RATIO - MIN_RATIO) * clamp(pointer.x / w, 0, 1));
          targetB = snap(MIN_RATIO + (MAX_RATIO - MIN_RATIO) * clamp(1 - pointer.y / h, 0, 1));
        } else {
          targetA = 3;
          targetB = 2;
        }
      }
      a = damp(a, targetA, 5, dt);
      b = damp(b, targetB, 5, dt);
      phase += dt * (reducedMotion ? 0.1 : 0.55);

      const clean = Math.abs(a - Math.round(a)) < 0.01 && Math.abs(b - Math.round(b)) < 0.01;

      // Phosphor persistence: fade instead of clearing.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';

      const cx = w / 2;
      const cy = h / 2;
      const rx = w * 0.38;
      const ry = h * 0.36;

      // Graticule
      ctx.strokeStyle = rgba(colors.border, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = -4; i <= 4; i++) {
        ctx.moveTo(cx + (rx * i) / 4, cy - ry);
        ctx.lineTo(cx + (rx * i) / 4, cy + ry);
      }
      for (let j = -3; j <= 3; j++) {
        ctx.moveTo(cx - rx, cy + (ry * j) / 3);
        ctx.lineTo(cx + rx, cy + (ry * j) / 3);
      }
      ctx.stroke();

      // Trace. Clean ratios close after one period; others draw a few turns.
      const turns = clean ? 1 : 1.5;
      ctx.beginPath();
      for (let i = 0; i <= SAMPLES; i++) {
        const t = (i / SAMPLES) * TAU * turns;
        const x = cx + rx * Math.sin(a * t + phase);
        const y = cy + ry * Math.sin(b * t);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = clean ? rgba(colors.accent, 0.9) : rgba(colors.fg, 0.4);
      ctx.stroke();

      // The beam
      const beamT = env.time * 1.4;
      const bx = cx + rx * Math.sin(a * beamT + phase);
      const by = cy + ry * Math.sin(b * beamT);
      ctx.fillStyle = rgba(colors.gold);
      ctx.beginPath();
      ctx.arc(bx, by, 2.5, 0, TAU);
      ctx.fill();

      // Readout panel: clear a strip so the text never smears.
      ctx.clearRect(0, h - 28, w, 28);
      ctx.font = `11px ${colors.fontMono}`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillStyle = clean ? rgba(colors.accent) : rgba(colors.muted);
      ctx.fillText(`x : y  ${a.toFixed(2)} : ${b.toFixed(2)}`, 12, h - 12);
      ctx.textAlign = 'right';
      ctx.fillStyle = locked ? rgba(colors.gold) : rgba(colors.muted, 0.6 + lockFlash * 0.4);
      ctx.fillText(locked ? 'locked' : 'free', w - 12, h - 12);
    },
  };
}

export default function Lissajous() {
  const canvasRef = useSketch(createLissajous);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="An oscilloscope tracing Lissajous figures; the pointer position sets the frequency ratio."
    />
  );
}

'use client';

import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './truchet.module.css';

const TARGET_SIZE = 40;
const STIFFNESS = 260;
const DAMPING = 16;
const WAVE_DELAY = 0.0022; // seconds per pixel
const QUARTER = Math.PI / 2;

type Pulse = { x: number; y: number; t: number };

function createTruchet(env: Env2D): Sketch2D {
  let cols = 0;
  let rows = 0;
  let size = TARGET_SIZE;
  let ox = 0;
  let oy = 0;
  let angle = new Float32Array(0);
  let velocity = new Float32Array(0);
  let target = new Float32Array(0);
  let scheduled = new Float32Array(0);
  let hovered = -1;
  const pulses: Pulse[] = [];

  const tileAt = (px: number, py: number) => {
    const i = Math.floor((px - ox) / size);
    const j = Math.floor((py - oy) / size);
    if (i < 0 || j < 0 || i >= cols || j >= rows) return -1;
    return j * cols + i;
  };

  return {
    resize() {
      cols = Math.max(1, Math.round(env.width / TARGET_SIZE));
      size = env.width / cols;
      rows = Math.max(1, Math.floor(env.height / size));
      ox = 0;
      oy = (env.height - rows * size) / 2;
      const n = cols * rows;
      angle = new Float32Array(n);
      velocity = new Float32Array(n);
      target = new Float32Array(n);
      scheduled = new Float32Array(n).fill(Number.POSITIVE_INFINITY);
      for (let k = 0; k < n; k++) {
        target[k] = angle[k] = (Math.random() < 0.5 ? 0 : 1) * QUARTER;
      }
      hovered = -1;
    },

    frame() {
      const { ctx, dt, pointer, colors, time } = env;

      for (const event of env.events) {
        if (event.type !== 'tap') continue;
        pulses.push({ x: event.x, y: event.y, t: time });
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < cols; i++) {
            const cx = ox + (i + 0.5) * size;
            const cy = oy + (j + 0.5) * size;
            scheduled[j * cols + i] = time + Math.hypot(cx - event.x, cy - event.y) * WAVE_DELAY;
          }
        }
      }

      const current = pointer.inside ? tileAt(pointer.x, pointer.y) : -1;
      if (current !== hovered) {
        if (current >= 0) target[current] += QUARTER;
        hovered = current;
      }

      const n = cols * rows;
      for (let k = 0; k < n; k++) {
        if (time >= scheduled[k]) {
          target[k] += QUARTER;
          scheduled[k] = Number.POSITIVE_INFINITY;
        }
        velocity[k] += ((target[k] - angle[k]) * STIFFNESS - velocity[k] * DAMPING) * dt;
        angle[k] += velocity[k] * dt;
      }

      ctx.clearRect(0, 0, env.width, env.height);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';

      const r = size / 2;
      const passes: [number, string][] = [
        [0, rgba(colors.muted, 0.55)],
        [1, rgba(colors.fg)],
        [2, rgba(colors.accent)],
      ];
      for (const [pass, stroke] of passes) {
        ctx.strokeStyle = stroke;
        ctx.beginPath();
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < cols; i++) {
            const k = j * cols + i;
            const moving = Math.abs(target[k] - angle[k]) > 0.02 || Math.abs(velocity[k]) > 0.2;
            const kind = k === hovered ? 2 : moving ? 1 : 0;
            if (kind !== pass) continue;

            const cx = ox + (i + 0.5) * size;
            const cy = oy + (j + 0.5) * size;
            const a = angle[k];
            const cos = Math.cos(a);
            const sin = Math.sin(a);
            // Two quarter arcs, centred on opposite corners of the rotated tile.
            for (const corner of [-1, 1]) {
              const lx = corner * r;
              const ly = corner * r;
              const px = cx + lx * cos - ly * sin;
              const py = cy + lx * sin + ly * cos;
              const start = a + (corner === -1 ? 0 : Math.PI);
              ctx.moveTo(px + Math.cos(start) * r, py + Math.sin(start) * r);
              ctx.arc(px, py, r, start, start + QUARTER);
            }
          }
        }
        ctx.stroke();
      }

      // Tap pulse
      for (let p = pulses.length - 1; p >= 0; p--) {
        const age = time - pulses[p].t;
        if (age > 0.9) {
          pulses.splice(p, 1);
          continue;
        }
        ctx.strokeStyle = rgba(colors.gold, 1 - age / 0.9);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pulses[p].x, pulses[p].y, age / WAVE_DELAY, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };
}

export default function Truchet() {
  const canvasRef = useSketch(createTruchet);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A grid of Truchet tiles forming a maze of curves; tiles spin as the pointer passes and in a wave when tapped."
    />
  );
}

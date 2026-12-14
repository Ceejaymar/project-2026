'use client';

import { clamp, TAU } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './jelly.module.css';

const N = 40;
const STEP = 1 / 240;
const MAX_STEPS = 10;
const GRAVITY = 460;
const EDGE_K = 1800;
const EDGE_DAMP = 16;
const PRESSURE = 5200;
const SHAPE_K = 110;
const GRAB_K = 700;
const POKE_RADIUS = 16;

function createJelly(env: Env2D): Sketch2D {
  const x = new Float32Array(N);
  const y = new Float32Array(N);
  const vx = new Float32Array(N);
  const vy = new Float32Array(N);
  const fx = new Float32Array(N);
  const fy = new Float32Array(N);
  let radius = 60;
  let edgeRest = 1;
  let restArea = 1;
  let grabbed = -1;
  let floor = 0;

  function build() {
    radius = Math.min(env.width, env.height) * 0.2;
    floor = env.height * 0.88;
    const cx = env.width / 2;
    const cy = env.height * 0.42;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      x[i] = cx + Math.cos(a) * radius;
      y[i] = cy + Math.sin(a) * radius;
      vx[i] = 0;
      vy[i] = 0;
    }
    edgeRest = 2 * radius * Math.sin(Math.PI / N);
    restArea = Math.PI * radius * radius;
    grabbed = -1;
  }

  function area() {
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      sum += x[i] * y[j] - x[j] * y[i];
    }
    return sum / 2;
  }

  function step(h: number) {
    const { pointer, width: w } = env;
    fx.fill(0);
    fy.fill(0);

    let mx = 0;
    let my = 0;
    for (let i = 0; i < N; i++) {
      mx += x[i];
      my += y[i];
      fy[i] += GRAVITY;
    }
    mx /= N;
    my /= N;

    const pressure = (PRESSURE * (restArea - area())) / restArea;

    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const dx = x[j] - x[i];
      const dy = y[j] - y[i];
      const d = Math.hypot(dx, dy) || 0.0001;
      const ux = dx / d;
      const uy = dy / d;
      const relative = (vx[j] - vx[i]) * ux + (vy[j] - vy[i]) * uy;
      const f = EDGE_K * (d - edgeRest) + EDGE_DAMP * relative;
      fx[i] += ux * f;
      fy[i] += uy * f;
      fx[j] -= ux * f;
      fy[j] -= uy * f;

      // Pressure pushes each edge outward along its normal.
      const p = pressure * d * 0.5;
      fx[i] += uy * p;
      fy[i] -= ux * p;
      fx[j] += uy * p;
      fy[j] -= ux * p;

      // A gentle pull back toward a round shape.
      const rx = x[i] - mx;
      const ry = y[i] - my;
      const r = Math.hypot(rx, ry) || 0.0001;
      fx[i] += (rx / r) * (radius - r) * SHAPE_K;
      fy[i] += (ry / r) * (radius - r) * SHAPE_K;
    }

    if (grabbed >= 0) {
      for (let o = -2; o <= 2; o++) {
        const k = (grabbed + o + N) % N;
        const weight = o === 0 ? 1 : o === -1 || o === 1 ? 0.45 : 0.15;
        fx[k] += (pointer.x - x[k]) * GRAB_K * weight - vx[k] * 20 * weight;
        fy[k] += (pointer.y - y[k]) * GRAB_K * weight - vy[k] * 20 * weight;
      }
    }

    for (let i = 0; i < N; i++) {
      vx[i] = (vx[i] + fx[i] * h) * (1 - 1.4 * h);
      vy[i] = (vy[i] + fy[i] * h) * (1 - 1.4 * h);
      x[i] += vx[i] * h;
      y[i] += vy[i] * h;

      // The pointer is a small solid ball that dents the surface.
      if (pointer.inside && grabbed < 0) {
        const dx = x[i] - pointer.x;
        const dy = y[i] - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < POKE_RADIUS && d > 0.0001) {
          const nx = dx / d;
          const ny = dy / d;
          x[i] = pointer.x + nx * POKE_RADIUS;
          y[i] = pointer.y + ny * POKE_RADIUS;
          const inward = vx[i] * nx + vy[i] * ny;
          if (inward < 0) {
            vx[i] -= nx * inward * 1.2;
            vy[i] -= ny * inward * 1.2;
          }
        }
      }

      if (y[i] > floor) {
        y[i] = floor;
        if (vy[i] > 0) vy[i] *= -0.2;
        vx[i] *= 0.995;
      }
      if (y[i] < 2) {
        y[i] = 2;
        vy[i] = Math.abs(vy[i]) * 0.3;
      }
      if (x[i] < 2 || x[i] > w - 2) {
        x[i] = clamp(x[i], 2, w - 2);
        vx[i] *= -0.3;
      }
    }
  }

  return {
    resize: build,

    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h } = env;

      for (const event of env.events) {
        if (event.type === 'down') {
          let best = -1;
          let bestDistance = radius * 0.6;
          for (let i = 0; i < N; i++) {
            const d = Math.hypot(x[i] - event.x, y[i] - event.y);
            if (d < bestDistance) {
              best = i;
              bestDistance = d;
            }
          }
          grabbed = best;
          if (best < 0) {
            // Tapped empty space: hop toward it.
            let mx = 0;
            for (let i = 0; i < N; i++) mx += x[i] / N;
            const kick = clamp((event.x - mx) * 2.2, -380, 380);
            for (let i = 0; i < N; i++) {
              vx[i] += kick;
              vy[i] -= 520;
            }
          }
        } else if (event.type === 'up') {
          grabbed = -1;
        } else if (event.type === 'doubletap' && grabbed < 0) {
          build();
        }
      }

      const steps = Math.min(MAX_STEPS, Math.max(1, Math.round(dt / STEP)));
      for (let s = 0; s < steps; s++) step(STEP);

      ctx.clearRect(0, 0, w, h);

      let mx = 0;
      let my = 0;
      let maxY = 0;
      for (let i = 0; i < N; i++) {
        mx += x[i] / N;
        my += y[i] / N;
        maxY = Math.max(maxY, y[i]);
      }

      // Floor and contact shadow
      ctx.strokeStyle = rgba(colors.border);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, floor + 0.5);
      ctx.lineTo(w, floor + 0.5);
      ctx.stroke();
      const lift = clamp((floor - maxY) / (h * 0.5), 0, 1);
      ctx.fillStyle = rgba(colors.fg, 0.08 * (1 - lift));
      ctx.beginPath();
      ctx.ellipse(mx, floor + 3, radius * (1 - lift * 0.5), 4, 0, 0, TAU);
      ctx.fill();

      const tracePath = (shrink: number) => {
        const px = (i: number) => x[i] + (mx - x[i]) * shrink;
        const py = (i: number) => y[i] + (my - y[i]) * shrink;
        ctx.beginPath();
        const last = N - 1;
        ctx.moveTo((px(last) + px(0)) / 2, (py(last) + py(0)) / 2);
        for (let i = 0; i < N; i++) {
          const j = (i + 1) % N;
          ctx.quadraticCurveTo(px(i), py(i), (px(i) + px(j)) / 2, (py(i) + py(j)) / 2);
        }
        ctx.closePath();
      };

      tracePath(0);
      ctx.fillStyle = rgba(colors.fg, 0.05);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = grabbed >= 0 ? rgba(colors.accent) : rgba(colors.fg);
      ctx.stroke();

      tracePath(0.32);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(colors.muted, 0.4);
      ctx.stroke();

      // Highlight
      ctx.strokeStyle = rgba(colors.fg, 0.35);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(mx, my, radius * 0.72, Math.PI * 1.15, Math.PI * 1.4);
      ctx.stroke();

      if (grabbed >= 0) {
        ctx.fillStyle = rgba(colors.accent);
        ctx.beginPath();
        ctx.arc(x[grabbed], y[grabbed], 3, 0, TAU);
        ctx.fill();
      } else if (pointer.inside) {
        ctx.strokeStyle = rgba(colors.muted, 0.6);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, POKE_RADIUS, 0, TAU);
        ctx.stroke();
      }
    },
  };
}

export default function Jelly() {
  const canvasRef = useSketch(createJelly);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A wobbling blob of jelly you can poke with the pointer, grab and fling."
    />
  );
}

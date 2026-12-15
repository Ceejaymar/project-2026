'use client';

import { damp, TAU } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './halftone-light.module.css';

const GAP = 9;
const MAX_STEPS = 40;
const EPSILON = 0.003;

type SDF = (x: number, y: number, z: number) => number;

const torus: SDF = (x, y, z) => {
  const q = Math.hypot(x, z) - 0.62;
  return Math.hypot(q, y) - 0.26;
};

const roundedBox: SDF = (x, y, z) => {
  const qx = Math.abs(x) - 0.48;
  const qy = Math.abs(y) - 0.48;
  const qz = Math.abs(z) - 0.48;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
  const inside = Math.min(Math.max(qx, qy, qz), 0);
  return outside + inside - 0.1;
};

const octahedron: SDF = (x, y, z) => (Math.abs(x) + Math.abs(y) + Math.abs(z) - 0.9) * 0.57735;

const links: SDF = (x, y, z) => {
  const a = Math.hypot(Math.hypot(x + 0.32, y) - 0.56, z) - 0.15;
  const b = Math.hypot(Math.hypot(x - 0.32, z) - 0.56, y) - 0.15;
  return Math.min(a, b);
};

const SHAPES: { name: string; sdf: SDF }[] = [
  { name: 'torus', sdf: torus },
  { name: 'links', sdf: links },
  { name: 'box', sdf: roundedBox },
  { name: 'octahedron', sdf: octahedron },
];

function createHalftoneLight(env: Env2D): Sketch2D {
  let shapeIndex = 0;
  let pop = 1;
  let popVelocity = 0;
  let lightX = 0.6;
  let lightY = 0.5;
  const accentDots: number[] = [];
  const dots: number[] = [];

  return {
    frame() {
      const { ctx, dt, pointer, colors, width: w, height: h, time, reducedMotion } = env;

      for (const event of env.events) {
        if (event.type === 'tap') {
          shapeIndex = (shapeIndex + 1) % SHAPES.length;
          pop = 0.55;
          popVelocity = 0;
        }
      }
      popVelocity += ((1 - pop) * 220 - popVelocity * 14) * dt;
      pop += popVelocity * dt;

      const cx = w / 2;
      const cy = h / 2;
      const scale = Math.min(w, h) * 0.4;

      // Light follows the pointer, or orbits on its own.
      const targetX = pointer.inside ? (pointer.x - cx) / scale : Math.cos(time * 0.6) * 1.1;
      const targetY = pointer.inside ? (cy - pointer.y) / scale : Math.sin(time * 0.6) * 0.8;
      lightX = damp(lightX, targetX, 8, dt);
      lightY = damp(lightY, targetY, 8, dt);
      const lightZ = -1.4;

      const spinT = reducedMotion ? 0.6 : time;
      const ay = spinT * 0.5;
      const ax = 0.55 + Math.sin(spinT * 0.3) * 0.35;
      const cay = Math.cos(-ay);
      const say = Math.sin(-ay);
      const cax = Math.cos(-ax);
      const sax = Math.sin(-ax);
      const shape = SHAPES[shapeIndex].sdf;
      const s = Math.max(0.05, pop);

      // World-space SDF: undo the rotation, then evaluate the shape.
      const sdf = (x: number, y: number, z: number) => {
        const x1 = x * cay + z * say;
        const z1 = -x * say + z * cay;
        const y2 = y * cax - z1 * sax;
        const z2 = y * sax + z1 * cax;
        return shape(x1 / s, y2 / s, z2 / s) * s;
      };

      ctx.clearRect(0, 0, w, h);
      dots.length = 0;
      accentDots.length = 0;

      const cols = Math.floor(w / GAP);
      const rows = Math.floor(h / GAP);
      const offsetX = (w - (cols - 1) * GAP) / 2;
      const offsetY = (h - (rows - 1) * GAP) / 2;

      ctx.fillStyle = rgba(colors.border);
      for (let j = 0; j < rows; j++) {
        const py = offsetY + j * GAP;
        const Y = (cy - py) / scale;
        for (let i = 0; i < cols; i++) {
          const px = offsetX + i * GAP;
          const X = (px - cx) / scale;
          if (X * X + Y * Y > 1.15 * 1.15) {
            ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
            continue;
          }

          // Orthographic ray toward +z.
          let z = -2;
          let hit = false;
          for (let step = 0; step < MAX_STEPS; step++) {
            const d = sdf(X, Y, z);
            if (d < EPSILON) {
              hit = true;
              break;
            }
            z += d;
            if (z > 2) break;
          }
          if (!hit) {
            ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
            continue;
          }

          // Tetrahedral normal
          const e = 0.002;
          const a = sdf(X + e, Y - e, z - e);
          const b = sdf(X - e, Y - e, z + e);
          const c = sdf(X - e, Y + e, z - e);
          const d = sdf(X + e, Y + e, z + e);
          let nx = a - b - c + d;
          let ny = -a - b + c + d;
          let nz = -a + b - c + d;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl;
          ny /= nl;
          nz /= nl;

          let lx = lightX - X;
          let ly = lightY - Y;
          let lz = lightZ - z;
          const ll = Math.hypot(lx, ly, lz) || 1;
          lx /= ll;
          ly /= ll;
          lz /= ll;

          const diffuse = Math.max(0, nx * lx + ny * ly + nz * lz);
          // Blinn-Phong with the viewer looking down +z.
          const hx = lx;
          const hy = ly;
          const hz = lz - 1;
          const hl = Math.hypot(hx, hy, hz) || 1;
          const spec = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl) ** 36;

          const shade = 0.06 + diffuse * 0.94;
          const size = GAP * 0.92 * shade ** 0.8;
          (spec > 0.5 ? accentDots : dots).push(px, py, size);
        }
      }

      ctx.fillStyle = rgba(colors.fg);
      for (let k = 0; k < dots.length; k += 3) {
        const size = dots[k + 2];
        ctx.fillRect(dots[k] - size / 2, dots[k + 1] - size / 2, size, size);
      }
      ctx.fillStyle = rgba(colors.accent);
      for (let k = 0; k < accentDots.length; k += 3) {
        const size = accentDots[k + 2];
        ctx.fillRect(accentDots[k] - size / 2, accentDots[k + 1] - size / 2, size, size);
      }

      // The lamp
      const lampX = cx + lightX * scale;
      const lampY = cy - lightY * scale;
      ctx.strokeStyle = rgba(colors.gold);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(lampX, lampY, 5, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = rgba(colors.gold);
      ctx.fillRect(lampX - 1, lampY - 1, 2, 2);

      ctx.fillStyle = rgba(colors.muted);
      ctx.font = `11px ${colors.fontMono}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${SHAPES[shapeIndex].name} ${shapeIndex + 1}/${SHAPES.length}`, 12, h - 12);
    },
  };
}

export default function HalftoneLight() {
  const canvasRef = useSketch(createHalftoneLight);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label="A slowly turning 3D shape drawn in halftone dots, lit by a lamp that follows the pointer."
    />
  );
}

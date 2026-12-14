'use client';

import { shuffle } from '../../_lib/math';
import { rgba } from '../../_lib/theme-colors';
import { type Env2D, type Sketch2D, useSketch } from '../../_lib/use-sketch';
import styles from './particle-words.module.css';

const WORDS = ['hello', 'touch', 'play', 'drift', 'again'];
const COUNT = 1800;
const REPEL_RADIUS = 70;
const STIFFNESS = 38;
const DAMPING = 7.5;

function createParticleWords(env: Env2D): Sketch2D {
  const x = new Float32Array(COUNT);
  const y = new Float32Array(COUNT);
  const vx = new Float32Array(COUNT);
  const vy = new Float32Array(COUNT);
  const tx = new Float32Array(COUNT);
  const ty = new Float32Array(COUNT);
  const bins: number[][] = [[], [], []];
  const sampler = document.createElement('canvas');
  const sctx = sampler.getContext('2d', { willReadFrequently: true });
  let word = 0;
  let placed = false;

  function sample(text: string) {
    if (!sctx) return;
    const w = Math.max(1, Math.floor(env.width));
    const h = Math.max(1, Math.floor(env.height));
    sampler.width = w;
    sampler.height = h;
    sctx.clearRect(0, 0, w, h);

    let size = h * 0.5;
    sctx.font = `italic ${size}px ${env.colors.fontDisplay}`;
    const measured = sctx.measureText(text).width;
    if (measured > w * 0.84) size *= (w * 0.84) / measured;
    sctx.font = `italic ${size}px ${env.colors.fontDisplay}`;
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillStyle = '#000';
    sctx.fillText(text, w / 2, h * 0.48);

    const data = sctx.getImageData(0, 0, w, h).data;
    const points: number[] = [];
    for (let py = 0; py < h; py += 2) {
      for (let px = 0; px < w; px += 2) {
        if (data[(py * w + px) * 4 + 3] > 140) points.push(px, py);
      }
    }
    if (points.length === 0) return;

    const order = shuffle(Array.from({ length: points.length / 2 }, (_, i) => i));
    for (let i = 0; i < COUNT; i++) {
      const k = order[i % order.length];
      tx[i] = points[k * 2] + (Math.random() - 0.5);
      ty[i] = points[k * 2 + 1] + (Math.random() - 0.5);
    }
  }

  function burst(strength: number) {
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * strength;
      vx[i] += Math.cos(a) * s;
      vy[i] += Math.sin(a) * s;
    }
  }

  return {
    resize() {
      sample(WORDS[word]);
      if (!placed) {
        for (let i = 0; i < COUNT; i++) {
          x[i] = Math.random() * env.width;
          y[i] = Math.random() * env.height;
        }
        placed = true;
      }
    },

    restyle() {
      sample(WORDS[word]);
    },

    frame() {
      const { ctx, dt, pointer, colors, time, reducedMotion } = env;

      for (const event of env.events) {
        if (event.type === 'tap') {
          word = (word + 1) % WORDS.length;
          sample(WORDS[word]);
          if (!reducedMotion) burst(420);
        }
      }

      for (const bin of bins) bin.length = 0;
      const jitter = reducedMotion ? 0 : 0.6;

      for (let i = 0; i < COUNT; i++) {
        const targetX = tx[i] + Math.sin(time * 1.3 + i) * jitter;
        const targetY = ty[i] + Math.cos(time * 1.1 + i * 1.7) * jitter;
        let ax = (targetX - x[i]) * STIFFNESS - vx[i] * DAMPING;
        let ay = (targetY - y[i]) * STIFFNESS - vy[i] * DAMPING;

        if (pointer.inside) {
          const dx = x[i] - pointer.x;
          const dy = y[i] - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < REPEL_RADIUS * REPEL_RADIUS) {
            const d = Math.sqrt(d2) || 1;
            const f = (1 - d / REPEL_RADIUS) ** 2 * (pointer.down ? 14000 : 6000);
            ax += (dx / d) * f;
            ay += (dy / d) * f;
          }
        }

        vx[i] += ax * dt;
        vy[i] += ay * dt;
        x[i] += vx[i] * dt;
        y[i] += vy[i] * dt;

        const speed = Math.abs(vx[i]) + Math.abs(vy[i]);
        bins[speed > 320 ? 2 : speed > 60 ? 1 : 0].push(i);
      }

      ctx.clearRect(0, 0, env.width, env.height);
      const fills = [rgba(colors.fg, 0.9), rgba(colors.muted, 0.8), rgba(colors.accent)];
      for (let b = 0; b < bins.length; b++) {
        ctx.fillStyle = fills[b];
        for (const i of bins[b]) ctx.fillRect(x[i] - 0.8, y[i] - 0.8, 1.6, 1.6);
      }

      ctx.fillStyle = rgba(colors.muted);
      ctx.font = `11px ${colors.fontMono}`;
      ctx.textAlign = 'left';
      ctx.fillText(
        `${String(word + 1).padStart(2, '0')} / ${String(WORDS.length).padStart(2, '0')}`,
        12,
        env.height - 12,
      );
    },
  };
}

export default function ParticleWords() {
  const canvasRef = useSketch(createParticleWords);

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      role="img"
      aria-label={`Words built from particles that scatter from the pointer: ${WORDS.join(', ')}.`}
    />
  );
}

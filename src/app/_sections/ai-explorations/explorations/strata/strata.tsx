'use client';

import { type DialConfig, useDialKit } from 'dialkit';
import { useCallback } from 'react';
import { flatten, mixColor, type RGB, rgba } from '../_lib/theme-colors';
import { type Tune, useDialSync, useTuning, useTuningActive } from '../_lib/tuning';
import { type Env2D, type Sketch2D, useSketch } from '../_lib/use-sketch';
import styles from './strata.module.css';

/** Tuning dials. The defaults here are the production values. */
const DIALS = {
  pour: {
    rate: [26, 2, 120, 1],
    spread: [7, 1, 30, 1],
    layerSeconds: [0.9, 0.2, 4, 0.05],
  },
  sand: {
    grainSize: [3, 2, 8, 1],
    fallSpeed: [2, 1, 8, 1],
    duneHeight: [1, 0, 2.5, 0.05],
  },
  cursor: {
    ringSize: [10, 0, 40, 1],
  },
} satisfies DialConfig;
/** Layer recipe: mix between muted and primary text, or the gold accent. */
const LAYERS: (number | 'gold')[] = [0.15, 0.4, 0.75, 0.4, 0.15, 'gold'];
const SHADES = 2;

function createStrata(env: Env2D, tune: Tune<typeof DIALS>): Sketch2D {
  let CELL = 3;
  let builtDune = 1;
  let gw = 0;
  let gh = 0;
  let grid = new Uint8Array(0);
  let image: ImageData | null = null;
  let pixels = new Uint32Array(0);
  const buffer = document.createElement('canvas');
  const bctx = buffer.getContext('2d');
  let palette = new Uint32Array(1);
  let pourTime = 0;
  let drain = 0;
  let parity = 0;

  const pack = (c: RGB) => (255 << 24) | (c.b << 16) | (c.g << 8) | c.r;

  function buildPalette() {
    const { colors } = env;
    const muted = flatten(colors.muted, colors.surface);
    const fg = flatten(colors.fg, colors.surface);
    palette = new Uint32Array(1 + LAYERS.length * SHADES);
    LAYERS.forEach((layer, i) => {
      const base = layer === 'gold' ? colors.gold : mixColor(muted, fg, layer);
      for (let s = 0; s < SHADES; s++) {
        const shade = mixColor(base, flatten(colors.surface, colors.surface), s * 0.12);
        palette[1 + i * SHADES + s] = pack(shade);
      }
    });
  }

  const grain = (layer: number) =>
    1 + (layer % LAYERS.length) * SHADES + (Math.random() < 0.5 ? 0 : 1);

  function seedDune() {
    for (let x = 0; x < gw; x++) {
      const height = Math.round(
        gh * builtDune * (0.12 + 0.08 * Math.sin((x / gw) * Math.PI) + 0.03 * Math.sin(x * 0.09)),
      );
      for (let y = gh - height; y < gh; y++) {
        grid[y * gw + x] = grain(Math.floor((gh - y) / 7));
      }
    }
  }

  function step() {
    parity ^= 1;
    for (let y = gh - 2; y >= 0; y--) {
      const row = y * gw;
      const below = row + gw;
      for (let n = 0; n < gw; n++) {
        const x = parity ? n : gw - 1 - n;
        const v = grid[row + x];
        if (!v) continue;
        if (!grid[below + x]) {
          grid[below + x] = v;
          grid[row + x] = 0;
          continue;
        }
        const first = Math.random() < 0.5 ? -1 : 1;
        const a = x + first;
        const b = x - first;
        if (a >= 0 && a < gw && !grid[below + a]) {
          grid[below + a] = v;
          grid[row + x] = 0;
        } else if (b >= 0 && b < gw && !grid[below + b]) {
          grid[below + b] = v;
          grid[row + x] = 0;
        }
      }
    }
  }

  function build() {
    CELL = tune.current.sand.grainSize;
    builtDune = tune.current.sand.duneHeight;
    gw = Math.max(1, Math.floor(env.width / CELL));
    gh = Math.max(1, Math.floor(env.height / CELL));
    grid = new Uint8Array(gw * gh);
    buffer.width = gw;
    buffer.height = gh;
    image = bctx?.createImageData(gw, gh) ?? null;
    pixels = image ? new Uint32Array(image.data.buffer) : new Uint32Array(0);
    buildPalette();
    seedDune();
  }

  return {
    resize: build,

    restyle: buildPalette,

    frame() {
      const { ctx, dt, pointer, colors } = env;
      const { pour, sand, cursor } = tune.current;
      // Grain size and dune height reshape the whole box, so they start it over.
      if (sand.grainSize !== CELL || sand.duneHeight !== builtDune) build();
      const LAYER_SECONDS = pour.layerSeconds;

      for (const event of env.events) {
        if (event.type === 'doubletap') drain = 1.8;
      }

      if (pointer.down && drain <= 0) {
        pourTime += dt;
        const layer = Math.floor(pourTime / LAYER_SECONDS);
        const cx = Math.floor(pointer.x / CELL);
        const cy = Math.floor(pointer.y / CELL);
        for (let i = 0; i < pour.rate; i++) {
          const gx = cx + Math.round((Math.random() - 0.5) * pour.spread);
          const gy = cy + Math.round((Math.random() - 0.5) * pour.spread * 0.57);
          if (gx < 0 || gx >= gw || gy < 0 || gy >= gh) continue;
          const k = gy * gw + gx;
          if (!grid[k]) grid[k] = grain(layer);
        }
      }

      if (drain > 0) {
        drain -= dt;
        grid.fill(0, (gh - 1) * gw);
      }

      for (let i = 0; i < sand.fallSpeed; i++) step();

      if (!image || !bctx) return;
      for (let k = 0; k < grid.length; k++) pixels[k] = grid[k] ? palette[grid[k]] : 0;
      bctx.putImageData(image, 0, 0);

      ctx.clearRect(0, 0, env.width, env.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(buffer, 0, 0, gw * CELL, gh * CELL);

      if (pointer.inside && cursor.ringSize > 0) {
        ctx.strokeStyle = pointer.down ? rgba(colors.accent) : rgba(colors.fg, 0.4);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, cursor.ringSize, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };
}

function StrataDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Strata', DIALS, { id: 'strata' });
  useDialSync(tune, values);
  return null;
}

export default function Strata() {
  const tune = useTuning(DIALS);
  const tuning = useTuningActive('strata');
  const factory = useCallback((env: Env2D) => createStrata(env, tune), [tune]);
  const canvasRef = useSketch(factory);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="A sand box: hold to pour grains that settle into layered strata; double tap to drain."
      />
      {process.env.NODE_ENV === 'development' && tuning && <StrataDials tune={tune} />}
    </>
  );
}

'use client';

import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import type { DialConfig } from 'dialkit';
import dynamic from 'next/dynamic';
import { useCallback, useRef } from 'react';
import { flatten, mixColor, type RGB, rgba } from '../_lib/theme-colors';
import { type Tune, useTuning, useTuningActive } from '../_lib/tuning';
import { type Env2D, type Sketch2D, useSketch } from '../_lib/use-sketch';
import styles from './strata.module.css';

/** Tuning dials. The defaults here are the production values. */
export const DIALS = {
  pour: {
    rate: [26, 2, 120, 1],
    spread: [7, 1, 30, 1],
    layerSeconds: [2, 0.2, 4, 0.05],
  },
  sand: {
    grainSize: [3, 2, 8, 1],
    fallSpeed: [2, 1, 8, 1],
    duneHeight: [1, 0, 2.5, 0.05],
  },
  color: {
    contrast: [1, 0.2, 1.5, 0.05],
    accentStrength: [1, 0, 1, 0.05],
    grainTexture: [0.14, 0, 0.4, 0.01],
  },
  cursor: {
    ringSize: [10, 0, 40, 1],
  },
} satisfies DialConfig;

/** The panel and DialKit itself load only when someone opens this tile's controls. */
const StrataDials = dynamic(() => import('./strata-dials'), { ssr: false });

/**
 * Layer recipe, bottom to top. Numbers are tones: 1 is the primary text colour, 0 the muted
 * text colour, negative values sink toward the background. Light and dark bands alternate for
 * contrast, with one purple and one gold band in each cycle.
 */
const LAYERS: (number | 'accent' | 'gold')[] = [-0.6, 0.55, 1, 'accent', -0.25, 0.85, 'gold', 0.2];
const SHADES = 2;

const DRAIN_SECONDS = 1.8;

type StrataSketch = Sketch2D & {
  /** Opens the floor: the same drain a double-click starts. */
  drain: () => void;
};

function createStrata(env: Env2D, tune: Tune<typeof DIALS>): StrataSketch {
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
  let paletteKey = '';
  let pourLayer = 0;
  let layerTime = 0;
  let drain = 0;
  let parity = 0;

  const pack = (c: RGB) => (255 << 24) | (c.b << 16) | (c.g << 8) | c.r;

  function buildPalette() {
    const { colors } = env;
    const { contrast, accentStrength, grainTexture } = tune.current.color;
    paletteKey = `${contrast}|${accentStrength}|${grainTexture}`;
    const surface = flatten(colors.surface, colors.surface);
    const muted = flatten(colors.muted, colors.surface);
    const fg = flatten(colors.fg, colors.surface);
    const tone = (value: number) => {
      const t = Math.max(-1, Math.min(1, value * contrast));
      // Never sink all the way into the background, or the band disappears.
      return t >= 0 ? mixColor(muted, fg, t) : mixColor(muted, surface, -t * 0.6);
    };
    palette = new Uint32Array(1 + LAYERS.length * SHADES);
    LAYERS.forEach((layer, i) => {
      const base =
        layer === 'accent' || layer === 'gold'
          ? mixColor(tone(0.5), layer === 'accent' ? colors.accent : colors.gold, accentStrength)
          : tone(layer);
      for (let s = 0; s < SHADES; s++) {
        palette[1 + i * SHADES + s] = pack(mixColor(base, surface, s * grainTexture));
      }
    });
  }

  const grain = (layer: number) =>
    1 + (layer % LAYERS.length) * SHADES + (Math.random() < 0.5 ? 0 : 1);

  /** A layer index that is never the one passed in, so neighbours always differ. */
  function otherLayer(previous: number) {
    return (previous + 1 + Math.floor(Math.random() * (LAYERS.length - 1))) % LAYERS.length;
  }

  /** A fresh landscape on every load: uneven humps and folded bands of random thickness. */
  function seedDune() {
    const phase = Math.random() * 100;
    const humps = Array.from({ length: 3 }, () => ({
      at: Math.random(),
      width: 0.12 + Math.random() * 0.28,
      height: 0.03 + Math.random() * 0.1,
    }));

    const bands: { top: number; layer: number }[] = [];
    let depth = 0;
    let layer = Math.floor(Math.random() * LAYERS.length);
    while (depth < gh) {
      depth += 3 + Math.floor(Math.random() * 9);
      bands.push({ top: depth, layer });
      layer = otherLayer(layer);
    }

    const heights = new Float32Array(gw);
    let total = 0;
    for (let x = 0; x < gw; x++) {
      const u = x / gw;
      let h = 0.06 + 0.012 * Math.sin(x * 0.13 + phase) + 0.006 * Math.sin(x * 0.41 + phase * 2);
      for (const hump of humps) h += hump.height * Math.exp(-(((u - hump.at) / hump.width) ** 2));
      heights[x] = Math.round(gh * builtDune * h);
      total += heights[x];
    }
    const average = total / gw;

    for (let x = 0; x < gw; x++) {
      const height = heights[x];
      const ripple = 3 * Math.sin((x / gw) * 9 + phase);
      for (let y = gh - height; y < gh; y++) {
        // Bands stretch with the terrain, so they bulge up under the humps like folded rock.
        const fromBottom = gh - y;
        const stretched = fromBottom * (average / Math.max(1, height));
        const d = Math.max(0, fromBottom * 0.4 + stretched * 0.6 + ripple);
        const band = bands.find((b) => d < b.top) ?? bands[bands.length - 1];
        grid[y * gw + x] = grain(band.layer);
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
    drain() {
      drain = DRAIN_SECONDS;
    },

    resize: build,

    restyle: buildPalette,

    frame() {
      const { ctx, dt, pointer, colors } = env;
      const { pour, sand, cursor } = tune.current;
      // Grain size and dune height reshape the whole box, so they start it over.
      if (sand.grainSize !== CELL || sand.duneHeight !== builtDune) build();
      const { contrast, accentStrength, grainTexture } = tune.current.color;
      if (`${contrast}|${accentStrength}|${grainTexture}` !== paletteKey) buildPalette();
      const LAYER_SECONDS = pour.layerSeconds;

      for (const event of env.events) {
        if (event.type === 'doubletap') drain = DRAIN_SECONDS;
        // Each new press starts a colour different from the last one poured.
        if (event.type === 'down') {
          pourLayer = otherLayer(pourLayer);
          layerTime = 0;
        }
      }

      if (pointer.down && drain <= 0) {
        layerTime += dt;
        if (layerTime > LAYER_SECONDS) {
          layerTime -= LAYER_SECONDS;
          pourLayer = (pourLayer + 1) % LAYERS.length;
        }
        const layer = pourLayer;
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

        if (drain <= 0) {
          grid.fill(0);
        }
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

export default function Strata() {
  const tune = useTuning(DIALS);
  const tuning = useTuningActive('strata');
  const sketchRef = useRef<StrataSketch | null>(null);
  const factory = useCallback(
    (env: Env2D) => {
      const sketch = createStrata(env, tune);
      sketchRef.current = sketch;
      return sketch;
    },
    [tune],
  );
  const canvasRef = useSketch(factory);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="A sand box: hold to pour grains that settle into layered strata; double tap to drain."
      />
      <p className={styles.label} data-side="left">
        Click and hold
      </p>
      <div className={styles.clear}>
        <p className={styles.label}>Double-click to clear</p>
        <button
          type="button"
          className={styles.reset}
          aria-label="Clear sand"
          title="Clear sand"
          onClick={() => sketchRef.current?.drain()}
        >
          <ArrowCounterClockwiseIcon aria-hidden="true" />
        </button>
      </div>
      {tuning && <StrataDials tune={tune} />}
    </>
  );
}

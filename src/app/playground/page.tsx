import type { Metadata } from 'next';
import type { ComponentType } from 'react';

import ExperimentCard, { formatNumber } from './_components/experiment-card';
import Cloth from './_experiments/cloth/cloth';
import Embers from './_experiments/embers/embers';
import ExplodedStack from './_experiments/exploded-stack/exploded-stack';
import HalftoneLight from './_experiments/halftone-light/halftone-light';
import HarpStrings from './_experiments/harp-strings/harp-strings';
import LiquidLens from './_experiments/liquid-lens/liquid-lens';
import ParticleWords from './_experiments/particle-words/particle-words';
import Ridgelines from './_experiments/ridgelines/ridgelines';
import RippleGrid from './_experiments/ripple-grid/ripple-grid';
import Shatter from './_experiments/shatter/shatter';
import Strata from './_experiments/strata/strata';
import Warp from './_experiments/warp/warp';
import WeightWave from './_experiments/weight-wave/weight-wave';
import styles from './playground.module.css';

export const metadata: Metadata = {
  title: 'Playground | Carlos',
  description: 'Thirteen small interactive experiments in motion, physics and type.',
};

type Experiment = {
  slug: string;
  title: string;
  hint: string;
  tags: readonly string[];
  Component: ComponentType;
};

/** Order is the numbering: add new experiments to the end so references stay valid. */
const EXPERIMENTS: Experiment[] = [
  {
    slug: 'liquid-lens',
    title: 'Liquid Lens',
    hint: 'Move over the type. Press to magnify.',
    tags: ['hover', 'press'],
    Component: LiquidLens,
  },
  {
    slug: 'ripple-grid',
    title: 'Ripple Grid',
    hint: 'Dots part around the cursor. Click to send a shockwave.',
    tags: ['hover', 'click'],
    Component: RippleGrid,
  },
  {
    slug: 'harp-strings',
    title: 'Harp',
    hint: 'Sweep sideways across the strings. Faster sweeps pluck harder.',
    tags: ['hover'],
    Component: HarpStrings,
  },
  {
    slug: 'weight-wave',
    title: 'Weight Wave',
    hint: 'Type gets heavier where you look. Click to push a wave through it.',
    tags: ['hover', 'click'],
    Component: WeightWave,
  },
  {
    slug: 'cloth',
    title: 'Cloth',
    hint: 'Hover to ruffle, drag to pull, yank to tear. Double-click to mend.',
    tags: ['hover', 'drag'],
    Component: Cloth,
  },
  {
    slug: 'strata',
    title: 'Strata',
    hint: 'Hold to pour. Layers change while you hold. Double-click to drain.',
    tags: ['hold'],
    Component: Strata,
  },
  {
    slug: 'halftone-light',
    title: 'Halftone Lamp',
    hint: 'The cursor is the lamp. Click for the next shape.',
    tags: ['hover', 'click'],
    Component: HalftoneLight,
  },
  {
    slug: 'exploded-stack',
    title: 'Exploded Stack',
    hint: 'Hover to pull a card apart into its layers. Click to pin it open.',
    tags: ['hover', 'click'],
    Component: ExplodedStack,
  },
  {
    slug: 'particle-words',
    title: 'Particle Words',
    hint: 'Brush the letters apart. Click for the next word.',
    tags: ['hover', 'click'],
    Component: ParticleWords,
  },
  {
    slug: 'warp',
    title: 'Warp',
    hint: 'Hold to accelerate. The cursor steers.',
    tags: ['hover', 'hold'],
    Component: Warp,
  },
  {
    slug: 'shatter',
    title: 'Shatter',
    hint: 'Hover to preview the cracks. Click to break it and watch it come back.',
    tags: ['hover', 'click'],
    Component: Shatter,
  },
  {
    slug: 'ridgelines',
    title: 'Ridgelines',
    hint: 'A peak rises under the cursor. Click to send a tremor through the land.',
    tags: ['hover', 'click'],
    Component: Ridgelines,
  },
  {
    slug: 'embers',
    title: 'Embers',
    hint: 'The cursor is a breeze. Press to stoke the fire and drop embers.',
    tags: ['hover', 'press'],
    Component: Embers,
  },
];

export default function PlaygroundPage() {
  return (
    <main id="main-content" tabIndex={-1} className={styles.page}>
      <header className={styles.header}>
        <p className={styles.kicker}>Playground</p>
        <h1 className={styles.title}>Thirteen small things to touch.</h1>
        <p className={styles.lead}>
          Experiments in motion, physics and type. Most respond to hover, some want a click or a
          long press. Each one only animates while it is on screen.
        </p>

        <nav aria-label="Experiments">
          <ol className={styles.index}>
            {EXPERIMENTS.map((experiment, i) => (
              <li key={experiment.slug}>
                <a href={`#${experiment.slug}`} title={experiment.title}>
                  {formatNumber(i + 1)}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      <div className={styles.grid}>
        {EXPERIMENTS.map(({ Component, ...experiment }, i) => (
          <ExperimentCard key={experiment.slug} number={i + 1} {...experiment}>
            <Component />
          </ExperimentCard>
        ))}
      </div>
    </main>
  );
}

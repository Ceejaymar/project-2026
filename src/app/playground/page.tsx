import type { Metadata } from 'next';
import type { ComponentType } from 'react';

import ExperimentCard, { formatNumber } from './_components/experiment-card';
import Cloth from './_experiments/cloth/cloth';
import DetentDial from './_experiments/detent-dial/detent-dial';
import ExplodedStack from './_experiments/exploded-stack/exploded-stack';
import FieldNeedles from './_experiments/field-needles/field-needles';
import Flock from './_experiments/flock/flock';
import HalftoneLight from './_experiments/halftone-light/halftone-light';
import HarpStrings from './_experiments/harp-strings/harp-strings';
import HoldToConfirm from './_experiments/hold-to-confirm/hold-to-confirm';
import Jelly from './_experiments/jelly/jelly';
import LiquidLens from './_experiments/liquid-lens/liquid-lens';
import Lissajous from './_experiments/lissajous/lissajous';
import ParticleWords from './_experiments/particle-words/particle-words';
import PendulumWave from './_experiments/pendulum-wave/pendulum-wave';
import RippleGrid from './_experiments/ripple-grid/ripple-grid';
import Shatter from './_experiments/shatter/shatter';
import SplitFlap from './_experiments/split-flap/split-flap';
import Strata from './_experiments/strata/strata';
import Truchet from './_experiments/truchet/truchet';
import Warp from './_experiments/warp/warp';
import WeightWave from './_experiments/weight-wave/weight-wave';
import styles from './playground.module.css';

export const metadata: Metadata = {
  title: 'Playground | Carlos',
  description: 'Twenty small interactive experiments in motion, physics and type.',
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
    slug: 'field-needles',
    title: 'Field Needles',
    hint: 'Needles find the cursor. Click to drop poles, click a pole to lift it.',
    tags: ['hover', 'click'],
    Component: FieldNeedles,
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
    slug: 'flock',
    title: 'Flock',
    hint: 'They scatter from the cursor. Click or drag to set a lure.',
    tags: ['hover', 'click'],
    Component: Flock,
  },
  {
    slug: 'strata',
    title: 'Strata',
    hint: 'Hold to pour. Layers change while you hold. Double-click to drain.',
    tags: ['hold'],
    Component: Strata,
  },
  {
    slug: 'truchet',
    title: 'Truchet',
    hint: 'Tiles turn as you pass over them. Click to send a wave of turns.',
    tags: ['hover', 'click'],
    Component: Truchet,
  },
  {
    slug: 'pendulum-wave',
    title: 'Pendulum Wave',
    hint: 'Drag sideways to scrub time. Click to release them all again.',
    tags: ['drag', 'click'],
    Component: PendulumWave,
  },
  {
    slug: 'halftone-light',
    title: 'Halftone Lamp',
    hint: 'The cursor is the lamp. Click for the next shape.',
    tags: ['hover', 'click'],
    Component: HalftoneLight,
  },
  {
    slug: 'hold-to-confirm',
    title: 'Hold to Confirm',
    hint: 'Press and hold, or hold Space. Let go early to cancel.',
    tags: ['hold'],
    Component: HoldToConfirm,
  },
  {
    slug: 'split-flap',
    title: 'Split Flap',
    hint: 'Click for the next message. Hover a flap to spin it all the way round.',
    tags: ['hover', 'click'],
    Component: SplitFlap,
  },
  {
    slug: 'lissajous',
    title: 'Lissajous',
    hint: 'Position sets the frequency ratio. Whole ratios snap and glow. Click to lock.',
    tags: ['hover', 'click'],
    Component: Lissajous,
  },
  {
    slug: 'jelly',
    title: 'Jelly',
    hint: 'Poke it, grab and fling it, or click beside it to make it hop.',
    tags: ['hover', 'drag'],
    Component: Jelly,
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
    slug: 'detent-dial',
    title: 'Detent Dial',
    hint: 'Spin the knob and feel it click into place. Arrow keys also turn it.',
    tags: ['drag', 'keys'],
    Component: DetentDial,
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
];

export default function PlaygroundPage() {
  return (
    <main id="main-content" tabIndex={-1} className={styles.page}>
      <header className={styles.header}>
        <p className={styles.kicker}>Playground</p>
        <h1 className={styles.title}>Twenty small things to touch.</h1>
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

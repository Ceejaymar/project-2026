import type { ComponentType } from 'react';

import Embers from './explorations/embers/embers';
import HarpStrings from './explorations/harp-strings/harp-strings';
import LiquidLens from './explorations/liquid-lens/liquid-lens';
import RippleGrid from './explorations/ripple-grid/ripple-grid';
import Strata from './explorations/strata/strata';

export type ExplorationSize = 'square' | 'wide' | 'tall';

export type AIExploration = {
  id: string;
  title: string;
  description: string;
  size: ExplorationSize;
  component?: ComponentType;
};

export const aiExplorations: AIExploration[] = [
  {
    id: 'liquid-lens',
    title: 'Liquid Lens',
    description: 'Move over the type. Press to magnify.',
    size: 'wide',
    component: LiquidLens,
  },
  {
    id: 'strata',
    title: 'Strata',
    description: 'Hold to pour. Layers change while you hold. Double-click to drain.',
    size: 'tall',
    component: Strata,
  },
  {
    id: 'ripple-grid',
    title: 'Ripple Grid',
    description: 'Dots part around the cursor. Click to send a shockwave.',
    size: 'square',
    component: RippleGrid,
  },
  // {
  //   id: 'harp-strings',
  //   title: 'Harp',
  //   description: 'Sweep sideways across the strings. Faster sweeps pluck harder.',
  //   size: 'square',
  //   component: HarpStrings,
  // },
  {
    id: 'embers',
    title: 'Embers',
    description: 'The cursor is a breeze. Press to stoke the fire and drop embers.',
    size: 'square',
    component: Embers,
  },
];

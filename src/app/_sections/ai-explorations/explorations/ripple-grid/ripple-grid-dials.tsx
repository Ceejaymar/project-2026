'use client';

import { useDialKit } from 'dialkit';
import { type Tune, useDialSync } from '../_lib/tuning';
import { DIALS } from './ripple-grid';

export default function RippleGridDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Ripple Grid', DIALS, { id: 'ripple-grid' });
  useDialSync(tune, values);
  return null;
}

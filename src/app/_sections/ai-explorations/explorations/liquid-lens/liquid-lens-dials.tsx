'use client';

import { useDialKit } from 'dialkit';
import { type Tune, useDialSync } from '../_lib/tuning';
import { DIALS } from './liquid-lens';

export default function LiquidLensDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Liquid Lens', DIALS, { id: 'liquid-lens' });
  useDialSync(tune, values);
  return null;
}

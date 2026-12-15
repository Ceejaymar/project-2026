'use client';

import { useDialKit } from 'dialkit';
import { type Tune, useDialSync } from '../_lib/tuning';
import { DIALS } from './harp-strings';

export default function HarpStringsDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Harp', DIALS, { id: 'harp-strings' });
  useDialSync(tune, values);
  return null;
}

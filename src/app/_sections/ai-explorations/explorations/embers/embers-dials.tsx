'use client';

import { useDialKit } from 'dialkit';
import { type Tune, useDialSync } from '../_lib/tuning';
import { DIALS } from './embers';

export default function EmbersDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Embers', DIALS, { id: 'embers' });
  useDialSync(tune, values);
  return null;
}

'use client';

import { useDialKit } from 'dialkit';
import { type Tune, useDialSync } from '../_lib/tuning';
import { DIALS } from './strata';

export default function StrataDials({ tune }: { tune: Tune<typeof DIALS> }) {
  const values = useDialKit('Strata', DIALS, { id: 'strata' });
  useDialSync(tune, values);
  return null;
}

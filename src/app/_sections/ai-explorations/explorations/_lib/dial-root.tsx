'use client';

import { DialRoot } from 'dialkit';
import 'dialkit/styles.css';
import { useTheme } from 'next-themes';

/** Loaded only in development, and only while an exploration's panel is open. */
export default function DevDialRoot() {
  const { resolvedTheme } = useTheme();
  return <DialRoot position="top-right" theme={resolvedTheme === 'dark' ? 'dark' : 'light'} />;
}

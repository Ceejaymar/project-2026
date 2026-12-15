'use client';

import { DialRoot, DialStore } from 'dialkit';
import 'dialkit/styles.css';
import { useTheme } from 'next-themes';

type DialPanelProps = {
  /** The open exploration's id, which is also its DialKit panel id. */
  panelId: string;
  onClose: () => void;
};

/**
 * Loaded the first time a panel is opened. DialKit's X only collapses its panel, so a
 * collapse is treated as closing: the panel unmounts and the tile button turns off.
 */
export default function DialPanel({ panelId, onClose }: DialPanelProps) {
  const { resolvedTheme } = useTheme();
  return (
    <DialRoot
      position="top-right"
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      productionEnabled
      onOpenChange={(open) => {
        if (open) return;
        // DialKit remembers the collapse per panel; reset it so the next open starts expanded.
        DialStore.setPanelOpen(panelId, true);
        onClose();
      }}
    />
  );
}

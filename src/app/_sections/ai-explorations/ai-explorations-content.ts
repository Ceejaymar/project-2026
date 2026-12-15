import type { ComponentType } from 'react';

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
    id: 'exploration-01',
    title: 'Exploration 01',
    description: 'An experimental visual interaction.',
    size: 'square',
  },
];

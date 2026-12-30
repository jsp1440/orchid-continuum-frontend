import type React from 'react';
import { HabenariaButterflyScene } from './HabenariaButterflyScene';

export interface SceneProps { stepId: string; reducedMotion: boolean }

/** Drawings available to sequences. A new sequence registers its drawing here. */
export const scenes: Record<string, React.FC<SceneProps>> = {
  'habenaria-butterfly': HabenariaButterflyScene,
};

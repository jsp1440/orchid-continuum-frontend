import { conceptSets, interactiveConcepts, prototypeTerms } from './concepts';
import { interactiveMedia } from './media';
import { interactivePlates } from './plates';
import { interactiveSequences } from './sequences';
import { interactiveSources } from './sources';
import type { InteractiveReference } from './types';

export const interactiveReference: InteractiveReference = {
  sources: interactiveSources, plates: interactivePlates, sequences: interactiveSequences, media: interactiveMedia,
  concepts: interactiveConcepts, sets: conceptSets, prototypeTerms,
};

export * from './types';

import type { LexiconAsset, LexiconEntry, LiteratureRecord } from '@/data/types';

/**
 * Interactive reference layer for the Illustrated Orchid Lexicon.
 *
 * This layer never replaces a Lexicon record. It attaches plates, step
 * sequences, media and sources to an existing record by slug, so a term gains
 * interactive material by adding data here and no component changes.
 */

export const INTERACTIVE_ASSET_ROOT = 'lexicon/interactive';

/** Points at one source and says exactly where in it the claim is supported. */
export interface EvidenceRef {
  sourceId: string;
  /** Section, figure or table in the source. */
  locator: string;
  /** Verbatim words from the source, when they are short enough to show. */
  quote?: string;
}

/** A paper, plus the sentence saying what this prototype relies on it for. */
export interface InteractiveSource extends LiteratureRecord {
  license: string;
  licenseUrl: string;
}

export interface PlateHotspot {
  id: string;
  label: string;
  /** Position in the plate's own pixel space. */
  x: number;
  y: number;
  /** Lexicon slug opened by this hotspot. Omit when the term has no record. */
  slug?: string;
  note?: string;
}

export interface InteractivePlate extends LexiconAsset {
  title: string;
  alt_text: string;
  url: string;
  /** Same drawing without its printed labels, for self-testing. */
  unlabelled_url?: string;
  /** Where the unlabelled drawing sits inside the labelled plate, in plate units, so markers stay on their parts. */
  unlabelled_box?: { y: number; height: number };
  width: number;
  height: number;
  hotspots: PlateHotspot[];
  /**
   * `draft_plate` art is not expert reviewed and may be absent from a build;
   * the viewer then says so rather than showing a broken picture.
   */
  origin: 'published_figure' | 'draft_plate';
  sourceIds: string[];
  /** What the reader should be careful about. */
  limits?: string;
}

export interface SequenceStep {
  id: string;
  title: string;
  /** Lexicon terms found in this text become links automatically. */
  narration: string;
  slugs: string[];
  evidence: EvidenceRef[];
  /** Says which parts of the drawing are not taken from the source. */
  schematicNote?: string;
}

export interface InteractiveSequence {
  id: string;
  title: string;
  example: string;
  lead: string;
  /** Key into the scene registry. */
  scene: string;
  steps: SequenceStep[];
}

export interface InteractiveMedia {
  id: string;
  kind: 'video' | 'micro_ct';
  title: string;
  url: string;
  poster: string;
  taxon: string;
  description: string;
  sourceId: string;
  figure: string;
  credit: string;
  /** CC BY asks for changes to be stated. */
  modifications: string;
}

export interface ConceptEdge {
  from: string;
  to: string;
  verb: string;
  explanation: string;
  evidence: EvidenceRef[];
}

export interface ConceptSet {
  id: string;
  title: string;
  lead: string;
  /** Node positions as percentages of the map. */
  nodes: { slug: string; x: number; y: number }[];
  edges: ConceptEdge[];
}

export interface InteractiveConcept {
  /** Must match a Lexicon slug or a prototype term slug. */
  slug: string;
  /** Why the term matters, in one or two sentences. */
  takeaway: string;
  evidence: EvidenceRef[];
  exception?: { text: string; evidence: EvidenceRef[] };
  plateIds: string[];
  sequenceIds: string[];
  mediaIds: string[];
}

/** Draft term used only until the Lexicon has its own record for the slug. */
export type PrototypeTerm = LexiconEntry & { evidence: EvidenceRef[] };

export interface InteractiveReference {
  sources: InteractiveSource[];
  plates: InteractivePlate[];
  sequences: InteractiveSequence[];
  media: InteractiveMedia[];
  concepts: InteractiveConcept[];
  sets: ConceptSet[];
  prototypeTerms: PrototypeTerm[];
}

/** Scientific names set in italics wherever this layer shows prose. */
export const SCIENTIFIC_NAME = /\b(?:(?:Habenaria|H\.) rhodocheila|Papilio helenus|Papilio nephelus|Bulbophyllum bicoloratum|Ophrys (?:sphegodes|episcopalis|cretensis)|Herminium monorchis|Dactylorhiza sambucina|Bletia purpurea|Chysis bractescens|Habenaria|Papilio|Ophrys|Dendrobium|Prasophyllum|Dactylorhiza|Herminium)\b/g;

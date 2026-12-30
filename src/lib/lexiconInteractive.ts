import type { LexiconEntry } from '@/data/types';
import {
  interactiveReference, type EvidenceRef, type InteractiveConcept, type InteractiveReference, type InteractiveSource,
} from '@/data/lexiconInteractive';

/** Lexicon terms that are also everyday words. Linking them in prose would mislead. */
const EVERYDAY_WORDS = new Set(['form', 'symmetry', 'texture', 'substance', 'petals', 'character-state']);

export const assetUrl = (path: string): string => `${import.meta.env?.BASE_URL ?? '/'}${path}`;

/** Lexicon records first; a prototype term fills a gap only while its slug has no record. */
export function withPrototypeTerms(entries: LexiconEntry[], reference: InteractiveReference = interactiveReference): LexiconEntry[] {
  const known = new Set(entries.map((entry) => entry.slug));
  return [...entries, ...reference.prototypeTerms.filter((term) => !known.has(term.slug))]
    .sort((a, b) => a.preferred_term.localeCompare(b.preferred_term));
}

export const isPrototypeTerm = (entry: LexiconEntry, reference: InteractiveReference = interactiveReference): boolean =>
  reference.prototypeTerms.some((term) => term.id === entry.id);

const key = (value: string) => value.trim().toLocaleLowerCase();

function namesOf(entry: LexiconEntry): string[] {
  return [entry.preferred_term, ...entry.preferred_term.split('/'), ...(entry.synonyms ?? [])].map(key).filter(Boolean);
}

export type TermIndex = Map<string, string>;

/** Every known name of a term, mapped to its slug. The first record to claim a name keeps it. */
export function buildTermIndex(entries: LexiconEntry[]): TermIndex {
  const index: TermIndex = new Map();
  entries.forEach((entry) => namesOf(entry).forEach((name) => { if (!index.has(name)) index.set(name, entry.slug); }));
  return index;
}

export const resolveTerm = (index: TermIndex, label: string): string | undefined => index.get(key(label));

export interface TextPart { text: string; slug?: string }

/** Splits prose into plain text and term links. Each term links once, and never to `currentSlug`. */
export function linkTerms(text: string, index: TermIndex, currentSlug?: string): TextPart[] {
  const names = [...index.entries()]
    .filter(([name, slug]) => slug !== currentSlug && !EVERYDAY_WORDS.has(slug) && !name.includes('/'))
    .map(([name]) => name)
    .sort((a, b) => b.length - a.length);
  if (!names.length) return [{ text }];
  const pattern = new RegExp(`\\b(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(s?)\\b`, 'gi');
  const parts: TextPart[] = [];
  const used = new Set<string>();
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const slug = index.get(key(match[1]));
    if (!slug || used.has(slug)) continue;
    used.add(slug);
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[0], slug });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function matchesQuery(entry: LexiconEntry, query: string): boolean {
  const needle = key(query);
  return !needle || [entry.preferred_term, entry.quick_definition ?? '', entry.category ?? '', ...(entry.synonyms ?? []), ...(entry.related_terminology ?? [])]
    .join(' ').toLocaleLowerCase().includes(needle);
}

export const getConcept = (slug: string, reference: InteractiveReference = interactiveReference): InteractiveConcept | undefined =>
  reference.concepts.find((concept) => concept.slug === slug);

export interface ConceptMaterial {
  concept?: InteractiveConcept;
  plates: InteractiveReference['plates'];
  sequences: InteractiveReference['sequences'];
  media: InteractiveReference['media'];
  sets: InteractiveReference['sets'];
  sources: InteractiveSource[];
}

/** Everything attached to one term, with the sources each part relies on. */
export function getMaterial(slug: string, reference: InteractiveReference = interactiveReference): ConceptMaterial {
  const concept = getConcept(slug, reference);
  const pick = <T extends { id: string }>(items: T[], ids: string[] = []) =>
    ids.map((id) => items.find((item) => item.id === id)).filter((item): item is T => Boolean(item));
  const plates = pick(reference.plates, concept?.plateIds);
  const sequences = pick(reference.sequences, concept?.sequenceIds);
  const media = pick(reference.media, concept?.mediaIds);
  const sets = reference.sets.filter((set) => set.nodes.some((node) => node.slug === slug));
  const term = reference.prototypeTerms.find((item) => item.slug === slug);
  const refs: EvidenceRef[] = [
    ...(term?.evidence ?? []), ...(concept?.evidence ?? []), ...(concept?.exception?.evidence ?? []),
    ...sequences.flatMap((sequence) => sequence.steps.flatMap((step) => step.evidence)),
    ...sets.flatMap((set) => set.edges.flatMap((edge) => edge.evidence)),
  ];
  const ids = [...refs.map((ref) => ref.sourceId), ...plates.flatMap((plate) => plate.sourceIds), ...media.map((item) => item.sourceId)];
  return { concept, plates, sequences, media, sets, sources: pick(reference.sources, [...new Set(ids)]) };
}

/** Problems that would leave a reader with a dead link, an unsourced claim or an unlicensed picture. */
export function validateReference(reference: InteractiveReference, entries: LexiconEntry[], scenes: string[]): string[] {
  const problems: string[] = [];
  const slugs = new Set(withPrototypeTerms(entries, reference).map((entry) => entry.slug));
  const sources = new Set(reference.sources.map((source) => source.id));
  const needSlug = (slug: string | undefined, where: string) => { if (slug && !slugs.has(slug)) problems.push(`${where}: unknown term "${slug}"`); };
  const needEvidence = (refs: EvidenceRef[], where: string) => {
    if (!refs.length) problems.push(`${where}: no evidence`);
    refs.forEach((ref) => { if (!sources.has(ref.sourceId)) problems.push(`${where}: unknown source "${ref.sourceId}"`); });
  };
  const unique = (items: { id: string }[], where: string) => {
    if (new Set(items.map((item) => item.id)).size !== items.length) problems.push(`${where}: duplicate id`);
  };
  unique(reference.sources, 'sources'); unique(reference.plates, 'plates'); unique(reference.sequences, 'sequences'); unique(reference.media, 'media');

  reference.sources.forEach((source) => { if (!source.doi || !source.license || !source.licenseUrl) problems.push(`source ${source.id}: missing DOI or licence`); });
  reference.prototypeTerms.forEach((term) => {
    needEvidence(term.evidence, `term ${term.slug}`);
    if (term.review_state !== 'draft') problems.push(`term ${term.slug}: prototype terms must stay draft`);
  });
  reference.plates.forEach((plate) => {
    const where = `plate ${plate.id}`;
    unique(plate.hotspots, where);
    if (!plate.sourceIds.length) problems.push(`${where}: no source`);
    plate.sourceIds.forEach((id) => { if (!sources.has(id)) problems.push(`${where}: unknown source "${id}"`); });
    if (!plate.provenance?.license) problems.push(`${where}: no licence statement`);
    if (plate.origin === 'draft_plate' && plate.status !== 'awaiting_review') problems.push(`${where}: draft plate not marked as awaiting review`);
    plate.hotspots.forEach((spot) => {
      needSlug(spot.slug, `${where}, ${spot.label}`);
      if (spot.x < 0 || spot.y < 0 || spot.x > plate.width || spot.y > plate.height) problems.push(`${where}, ${spot.label}: outside the plate`);
    });
  });
  reference.sequences.forEach((sequence) => {
    if (!scenes.includes(sequence.scene)) problems.push(`sequence ${sequence.id}: no scene "${sequence.scene}"`);
    unique(sequence.steps, `sequence ${sequence.id}`);
    sequence.steps.forEach((step) => { needEvidence(step.evidence, `step ${step.id}`); step.slugs.forEach((slug) => needSlug(slug, `step ${step.id}`)); });
  });
  reference.media.forEach((item) => {
    if (!sources.has(item.sourceId)) problems.push(`media ${item.id}: unknown source`);
    if (!item.credit || !item.modifications) problems.push(`media ${item.id}: missing credit or change notice`);
  });
  reference.concepts.forEach((concept) => {
    const where = `concept ${concept.slug}`;
    needSlug(concept.slug, where); needEvidence(concept.evidence, where);
    if (concept.exception) needEvidence(concept.exception.evidence, `${where} exception`);
    const check = (ids: string[], items: { id: string }[]) => ids.forEach((id) => { if (!items.some((item) => item.id === id)) problems.push(`${where}: unknown item "${id}"`); });
    check(concept.plateIds, reference.plates); check(concept.sequenceIds, reference.sequences); check(concept.mediaIds, reference.media);
  });
  reference.sets.forEach((set) => {
    const nodes = new Set(set.nodes.map((node) => node.slug));
    nodes.forEach((slug) => needSlug(slug, `set ${set.id}`));
    set.edges.forEach((edge) => {
      if (!nodes.has(edge.from) || !nodes.has(edge.to)) problems.push(`set ${set.id}: link ${edge.from} to ${edge.to} leaves the set`);
      needEvidence(edge.evidence, `set ${set.id}, ${edge.from} to ${edge.to}`);
    });
  });
  return problems;
}

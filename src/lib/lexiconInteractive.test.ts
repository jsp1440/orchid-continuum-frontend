import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { scenes } from '@/components/lexicon/interactive/scenes';
import { clampView, HOME, MAX_ZOOM, zoomAt } from '@/components/lexicon/interactive/usePanZoom';
import { famousLexiconSupplement } from '@/data/famousLexiconSupplement';
import { entries as baseEntries } from '@/data/lexiconEntries';
import { interactiveReference } from '@/data/lexiconInteractive';
import { parseRoute } from '@/features/lexicon/lexiconRoute';
import { buildTermIndex, getMaterial, isObservation, linkTerms, matchesQuery, resolveTerm, sharedNames, validateReference, withPrototypeTerms } from './lexiconInteractive';

const entries = [...baseEntries, ...famousLexiconSupplement];
const terms = withPrototypeTerms(entries);
const index = buildTermIndex(terms);

describe('interactive reference data', () => {
  it('has no dead links, unsourced claims or unlicensed media', () => {
    expect(validateReference(interactiveReference, entries, Object.keys(scenes))).toEqual([]);
  });

  it('reports each kind of broken record', () => {
    const broken = structuredClone(interactiveReference);
    broken.concepts[0].evidence = [];
    broken.concepts[0].plateIds = ['missing-plate'];
    broken.sequences[0].scene = 'missing-scene';
    broken.sequences[0].steps[0].slugs = ['missing-term'];
    broken.media[0].credit = '';
    const problems = validateReference(broken, entries, Object.keys(scenes)).join('\n');
    for (const text of ['no evidence', 'missing-plate', 'missing-scene', 'missing-term', 'missing credit']) expect(problems).toContain(text);
  });

  const problemsAfter = (change: (reference: typeof interactiveReference) => void, records = entries) => {
    const reference = structuredClone(interactiveReference);
    change(reference);
    return validateReference(reference, records, Object.keys(scenes));
  };

  it.each<[string, (reference: typeof interactiveReference) => void, string]>([
    ['a citation to a missing paper', (r) => { r.concepts[0].evidence[0].sourceId = 'gone'; }, 'concept pollination: unknown source "gone"'],
    ['a paper whose link is not a web address', (r) => { r.sources[0].url = 'javascript:alert(1)'; }, 'source chen-2021: broken link'],
    ['a paper with a malformed DOI', (r) => { r.sources[0].doi = 'ece3.7242'; }, 'source chen-2021: broken link'],
    ['a second concept for one term', (r) => { r.concepts.push(structuredClone(r.concepts[0])); }, 'concepts: duplicate term "pollination"'],
    ['a second draft record for one term', (r) => { r.prototypeTerms.push(structuredClone(r.prototypeTerms[0])); }, 'prototype terms: duplicate term "pollination"'],
    ['a name that two terms claim', (r) => { r.prototypeTerms[0].synonyms = ['Rostellum']; }, 'name "rostellum": claimed by pollination and rostellum'],
    ['a plate with no picture', (r) => { r.plates[0].url = ''; }, 'plate OC-PLATE-005: missing picture or description'],
    ['a drawing labelled as an observation', (r) => { r.plates[0].kind = 'annotated_photograph'; }, 'plate OC-PLATE-005: drawing labelled as an observation'],
  ])('rejects %s', (_, change, problem) => {
    expect(problemsAfter(change)).toContain(problem);
  });

  it('gives the same answer every time and in any record order', () => {
    const run = (records: typeof entries) => problemsAfter((r) => { r.prototypeTerms[0].synonyms = ['Rostellum', 'Spur']; r.concepts[0].evidence = []; }, records);
    const first = run(entries);
    expect(first.length).toBeGreaterThan(0);
    expect(run(entries)).toEqual(first);
    expect([...run([...entries].reverse())].sort()).toEqual([...first].sort());
  });

  it('calls every draft plate an illustration and every published figure an observation', () => {
    interactiveReference.plates.forEach((plate) => expect(isObservation(plate.kind), plate.id).toBe(plate.origin === 'published_figure'));
  });

  it('ships every published figure and video, and keeps draft plates out of the repository', () => {
    const published = interactiveReference.plates.filter((plate) => plate.origin === 'published_figure').map((plate) => plate.url);
    const files = [...published, ...interactiveReference.media.flatMap((item) => [item.url, item.poster])];
    expect(files.filter((file) => !existsSync(`public/${file}`))).toEqual([]);
    const drafts = interactiveReference.plates.filter((plate) => plate.origin === 'draft_plate');
    expect(drafts.length).toBeGreaterThan(0);
    drafts.forEach((plate) => expect(plate.url).toContain('/draft-plates/'));
    expect(readFileSync('.gitignore', 'utf8')).toContain('public/lexicon/interactive/draft-plates/');
  });

  it('connects the four demonstration concepts, each with a plate, a step sequence and a video', () => {
    for (const slug of ['pollination', 'pollinium', 'column', 'rostellum']) {
      const material = getMaterial(slug);
      expect(material.sets, slug).toHaveLength(1);
      expect(material.plates.length, slug).toBeGreaterThan(0);
      expect(material.sequences.length, slug).toBeGreaterThan(0);
      expect(material.media.length, slug).toBeGreaterThan(0);
      expect(material.sources.length, slug).toBeGreaterThan(0);
    }
  });
});

describe('term index and links', () => {
  it('never replaces a Lexicon record with a prototype term', () => {
    const record = { ...entries[0], id: 'canonical-pollination', slug: 'pollination', preferred_term: 'Pollination' };
    const merged = withPrototypeTerms([...entries, record]);
    expect(merged.filter((entry) => entry.slug === 'pollination').map((entry) => entry.id)).toEqual(['canonical-pollination']);
    expect(terms.length).toBe(new Set(terms.map((entry) => entry.slug)).size);
  });

  it('resolves either half of a paired name', () => {
    expect(resolveTerm(index, 'Column')).toBe('column');
    expect(resolveTerm(index, 'gynostemium')).toBe('column');
    expect(resolveTerm(index, 'not a term')).toBeUndefined();
  });

  it('links a name to neither term when two claim it', () => {
    const rival = { ...entries[0], id: 'rival', slug: 'rival', preferred_term: 'Rival', synonyms: ['Rostellum'] };
    expect(sharedNames(terms).size).toBe(0);
    for (const records of [[...terms, rival], [rival, ...terms]]) {
      expect(resolveTerm(buildTermIndex(records), 'rostellum')).toBeUndefined();
      expect(resolveTerm(buildTermIndex(records), 'rival')).toBe('rival');
    }
  });

  it('links each term once, never to itself, and preserves the text', () => {
    const text = 'The rostellum holds the pollinia; the rostellum is part of the column.';
    const parts = linkTerms(text, index, 'column');
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(parts.flatMap((part) => part.slug ?? [])).toEqual(['rostellum', 'pollinium']);
  });

  it('searches definitions as well as names', () => {
    expect(terms.filter((entry) => matchesQuery(entry, 'ROSTELL')).some((entry) => entry.slug === 'rostellum')).toBe(true);
    expect(terms.filter((entry) => matchesQuery(entry, ' ')).length).toBe(terms.length);
    expect(terms.filter((entry) => matchesQuery(entry, 'zzzz'))).toEqual([]);
  });

  it('reads the term from the address', () => {
    expect(parseRoute('/lexicon/interactive', '')).toEqual({ view: 'interactive', slug: undefined });
    expect(parseRoute('/lexicon/interactive/rostellum', '')).toEqual({ view: 'interactive', slug: 'rostellum' });
  });
});

describe('plate zoom', () => {
  it('keeps the point under the finger still', () => {
    const view = zoomAt(HOME, 2, 100, 50, 400, 300);
    expect(view).toEqual({ scale: 2, x: -100, y: -50 });
  });

  it('never leaves the plate or passes the zoom limits', () => {
    expect(clampView({ scale: 2, x: 500, y: -5000 }, 400, 300)).toEqual({ scale: 2, x: 0, y: -300 });
    expect(zoomAt(HOME, 100, 0, 0, 400, 300).scale).toBe(MAX_ZOOM);
    expect(zoomAt(HOME, 0.1, 200, 150, 400, 300)).toMatchObject({ scale: 1 });
  });
});

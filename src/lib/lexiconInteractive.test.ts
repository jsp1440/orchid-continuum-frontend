import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { scenes } from '@/components/lexicon/interactive/scenes';
import { clampView, HOME, MAX_ZOOM, zoomAt } from '@/components/lexicon/interactive/usePanZoom';
import { famousLexiconSupplement } from '@/data/famousLexiconSupplement';
import { entries as baseEntries } from '@/data/lexiconEntries';
import { interactiveReference } from '@/data/lexiconInteractive';
import { parseRoute } from '@/features/lexicon/lexiconRoute';
import { buildTermIndex, getMaterial, linkTerms, matchesQuery, resolveTerm, validateReference, withPrototypeTerms } from './lexiconInteractive';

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

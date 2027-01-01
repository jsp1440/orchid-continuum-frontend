// @vitest-environment jsdom
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DisplayPreferencesProvider } from '@/contexts/DisplayPreferences';
import { famousLexiconSupplement } from '@/data/famousLexiconSupplement';
import { entries as baseEntries } from '@/data/lexiconEntries';
import { InteractiveReferenceView } from './InteractiveReferenceView';
import { Citations } from './TermText';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const entries = [...baseEntries, ...famousLexiconSupplement];
let container: HTMLDivElement;
let root: Root;

const Harness: React.FC<{ start?: string; records?: typeof entries }> = ({ start, records = entries }) => {
  const [slug, setSlug] = useState(start);
  return <DisplayPreferencesProvider><InteractiveReferenceView entries={records} slug={slug} onSelect={setSlug} onOpenEntry={() => undefined} /></DisplayPreferencesProvider>;
};
const show = (start?: string, records?: typeof entries) => act(async () => { root.render(<Harness start={start} records={records} />); });
const button = (name: string) => {
  const found = [...document.querySelectorAll('button')].find((item) => (item.getAttribute('aria-label') ?? item.textContent)?.trim() === name);
  if (!found) throw new Error(`no button "${name}"`);
  return found;
};
const click = (target: HTMLElement) => act(async () => { target.click(); });
const title = () => container.querySelector('h2')?.textContent;

beforeEach(() => {
  window.matchMedia = window.matchMedia ?? (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) as unknown as MediaQueryList);
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

describe('interactive reference view', () => {
  it('opens on pollination, labelled as an unreviewed prototype and a draft term', async () => {
    await show();
    expect(title()).toBe('Pollination');
    expect(container.querySelector('[role="note"]')?.textContent).toMatch(/Prototype.*No botanist has reviewed/);
    expect(container.textContent).toContain('New draft term, not yet a Lexicon record');
  });

  it('filters the index as the reader types', async () => {
    await show();
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'rostell');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const list = container.querySelector('aside')!.textContent;
    expect(list).toContain('Rostellum');
    expect(list).not.toContain('Bark mix');
  });

  it('opens a related term, then moves to its own plates', async () => {
    await show();
    await click(button('Rostellum'));
    expect(title()).toBe('Rostellum');
    expect(container.querySelector('figure img')).not.toBeNull();
  });

  it('steps through the pollination sequence', async () => {
    await show();
    expect(container.textContent).toContain('Step 1 of 8');
    const first = container.querySelector('[aria-current="step"]')!.getAttribute('aria-label');
    await click(button('Next step'));
    expect(container.textContent).toContain('Step 2 of 8');
    expect(container.querySelector('[aria-current="step"]')!.getAttribute('aria-label')).not.toBe(first);
  });

  it('reports the lobe experiment as percentages of flowers, not of pollinia or fruit', async () => {
    await show();
    await click(button('Step 8: What if the rostellar lobe is cut away?'));
    const chart = [...container.querySelectorAll('[role="img"]')].find((item) => item.textContent?.includes('Lobe intact'))!;
    expect(chart.textContent).toMatch(/Flowers with at least one pollinium removedLobe intact75\.30%Lobe cut away86\.66%/);
    expect(chart.textContent).toMatch(/Flowers that received pollenLobe intact83\.33%Lobe cut away70\.00%/);
    const description = chart.getAttribute('aria-label')!;
    expect(description).toContain('75.30 percent of flowers had at least one pollinium removed and 83.33 percent of flowers received pollen');
    expect(description).toContain('86.66 percent of flowers had at least one pollinium removed and 70.00 percent of flowers received pollen');
    expect(description).not.toMatch(/percent of (pollinia|stigmas)/);
    expect(container.textContent).toContain('It does not show an effect on fruit or seed.');
  });

  it('opens the source drawer with paper links and licences', async () => {
    await show('rostellum');
    await click([...document.querySelectorAll('button')].find((item) => /^Sources \(/.test(item.textContent ?? ''))!);
    const drawer = document.querySelector('[role="dialog"]')!;
    expect(drawer.textContent).toContain('Sources for Rostellum');
    expect(drawer.textContent).toContain('CC BY 4.0');
    expect(drawer.querySelector('a[href^="https://doi.org/10.1371/journal.pone.0072688"]')).not.toBeNull();
  });

  it('says so when a draft plate is not in this copy, and keeps the draft label', async () => {
    await show('column');
    expect(container.textContent).toContain('Draft, not expert reviewed');
    await act(async () => { container.querySelector('figure img')!.dispatchEvent(new Event('error')); });
    expect(container.textContent).toContain('This plate is not included in this copy of the site.');
  });

  it('goes from a term to its definition, its picture and the exact paper behind it', async () => {
    await show();
    await click(button('Rostellum'));
    expect(container.textContent).toContain(entries.find((entry) => entry.slug === 'rostellum')!.quick_definition);
    expect(container.querySelector('figure img')!.getAttribute('src')).toContain('chen-2021-fig4.jpg');
    expect(container.querySelector('figure')!.textContent).toContain('Observation. Recorded from real specimens');
    await click(button('Source'));
    const cited = document.querySelector('[role="dialog"] #source-chen-2021')!;
    expect(cited.className).toContain('ring-2');
    expect(cited.querySelector('a[href="https://doi.org/10.1002/ece3.7242"]')).not.toBeNull();
  });

  it('calls a drawing an illustration, even when its file is missing', async () => {
    await show('column');
    const figure = container.querySelector('figure')!;
    expect(figure.textContent).toContain('Illustration. A drawing that explains the idea.');
    await act(async () => { figure.querySelector('img')!.dispatchEvent(new Event('error')); });
    expect(figure.textContent).toContain('This plate is not included in this copy of the site.');
    expect(figure.textContent).toContain('Illustration. A drawing that explains the idea.');
    expect(figure.textContent).not.toContain('Observation.');
  });

  it('marks a disputed term, and only a disputed term', async () => {
    await show('pollinator-syndrome');
    expect(container.textContent).toContain('Certainty: Competing hypotheses');
    expect(container.textContent).toContain('Disputed. The Lexicon does not treat this term as settled.');
    await click(button('Spur'));
    expect(title()).toBe('Spur');
    expect(container.textContent).not.toContain('Disputed.');
  });

  it('offers no link for a name that two terms share', async () => {
    await show('column', [...entries, { ...entries[0], id: 'rival', slug: 'rival', preferred_term: 'Rival', synonyms: ['Callus'] }, { ...entries[0], id: 'rival-2', slug: 'rival-2', preferred_term: 'Rival two', synonyms: ['Callus'] }].map((entry) => entry.slug === 'column' ? { ...entry, related_terminology: ['Callus', 'Nothing here'] } : entry));
    expect(container.textContent).toContain('Callus, used for more than one term');
    expect(container.textContent).toContain('Nothing here, no record yet');
  });

  it('shows a citation to a missing paper as plain text, not a dead link', async () => {
    await act(async () => { root.render(<Citations refs={[{ sourceId: 'gone', locator: 'Figure 1' }]} onCite={() => undefined} />); });
    expect(container.textContent).toBe('Source missing, Figure 1');
    expect(container.querySelector('button')).toBeNull();
  });

  it('shows a term without interactive material plainly', async () => {
    await show('basionym');
    expect(title()).toBe('Basionym');
    expect(container.textContent).toContain('No interactive plate or animation for this term yet.');
  });
});

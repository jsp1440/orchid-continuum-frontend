import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The display settings only reach these screens through the `--lex-*` colours in
 * index.css and rem type. A fixed light colour here would stay light in dark mode.
 */
const css = readFileSync('src/index.css', 'utf8');
const DIR = 'src/components/lexicon/interactive';

type Values = Record<string, string>;
function block(selector: string): Values {
  const at = css.indexOf(`\n  ${selector} {`);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  return Object.fromEntries([...css.slice(at, css.indexOf('}', at)).matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const root = Object.assign({}, ...[...css.matchAll(/\n {2}:root \{([^}]*)\}/g)].map((m) => Object.fromEntries([...m[1].matchAll(/--([\w-]+):\s*([^;/]+);/g)].map((v) => [v[1], v[2].trim()])))) as Values;
const dark = { ...root, ...block('.dark'), ...block('.dark .lexicon-themed') };
const high = block("[data-contrast='high'] .lexicon-themed");
const modes: Record<string, Values> = {
  light: root,
  dark,
  'light, high contrast': { ...root, ...high },
  'dark, high contrast': { ...dark, ...high, ...block(".dark[data-contrast='high'] .lexicon-themed") },
};

function luminance(values: Values, name: string): number {
  let raw = values[name];
  while (raw.startsWith('var(')) raw = values[raw.slice(6, -1)];
  const [h, s, l] = raw.match(/[\d.]+/g)!.map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const channel = (n: number) => { const k = (n + h / 30) % 12; const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe('interactive Lexicon display settings', () => {
  for (const [mode, values] of Object.entries(modes)) {
    it(`keeps text readable: ${mode}`, () => {
      const wanted = mode.includes('high') ? 7 : 4.5;
      for (const surface of ['paper', 'surface', 'soft', 'band']) {
        for (const text of ['strong', 'ink', 'body', 'muted', 'faint', 'link', 'link-deep', 'evidence', 'eyebrow']) {
          expect(ratio(luminance(values, `lex-${text}`), luminance(values, `lex-${surface}`)), `${text} on ${surface}`).toBeGreaterThanOrEqual(wanted);
        }
      }
      expect(ratio(luminance(values, 'lex-accent'), 1), 'white on accent').toBeGreaterThanOrEqual(4.5);
    });
  }

  it('uses no fixed light surface, fixed grey text or pixel type', () => {
    const problems = readdirSync(DIR).filter((file) => file.endsWith('.tsx') && !file.includes('.test.')).flatMap((file) =>
      [...readFileSync(`${DIR}/${file}`, 'utf8').matchAll(/\b(?:text-stone-\d+|border-stone-\d+|bg-white(?!\/)|bg-stone-(?:50|100|200|300)|text-\[[\d.]+px\])/g)].map((m) => `${file}: ${m[0]}`));
    expect(problems).toEqual([]);
  });

  it('themes both drawers, which render outside the page wrapper', () => {
    for (const file of ['InteractiveReferenceView.tsx', 'SourceDrawer.tsx']) expect(readFileSync(`${DIR}/${file}`, 'utf8')).toMatch(/<SheetContent[^>]*className="lexicon-themed /);
    expect(readFileSync('src/features/lexicon/LexiconAppLayout.tsx', 'utf8')).toContain("route.view==='interactive'?'lexicon-themed'");
  });
});

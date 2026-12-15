// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DatasetRecordCount } from '@/components/orchid/SourceBadges';

afterEach(() => cleanup());

describe('Habitat Journey provenance: a GBIF record count is not a GBIF record', () => {
  it('shows the count as text with no link', () => {
    render(<DatasetRecordCount dataset="GBIF" count={1234} />);
    const chip = screen.getByTestId('dataset-record-count');
    expect(chip.textContent).toBe('GBIF · 1,234 records');
    expect(chip.closest('a')).toBeNull();
    expect(document.querySelector('a[href*="gbif.org"]')).toBeNull();
  });

  it('is what the Habitat Journey mounts, instead of a citation linking the count as an occurrence id', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/pages/HabitatJourney.tsx'), 'utf8');
    expect(source).toContain('<DatasetRecordCount dataset="GBIF" count={species.ingestedOccurrenceCount} />');
    expect(source).not.toMatch(/sourceRecordId=\{`\$\{species\.ingestedOccurrenceCount\}`\}/);
  });
});

import type { LiteratureRecord } from '@/data/types';

export interface PublishedFigure {
  anchorId: string;
  label: string;
  source: LiteratureRecord;
}

/**
 * Published source figures shown on a concept page. They are display links, not
 * record assets or stored relationships, so they never change coverage counts.
 */
const FIGURES: Record<string, PublishedFigure> = {
  velamen: {
    anchorId: 'velamen-micrographs',
    label: 'Dendrobium nobile velamen, Fig. 2b and 2c',
    source: {
      id: 'doi:10.1007/s00339-020-04047-7',
      title: 'Aerial roots of orchids: the velamen radicum as a porous material for efficient imbibition of water',
      authors: ['Hauber', 'Konrad', 'Roth-Nebelsick'],
      year: 2020,
      journal: 'Applied Physics A 126, 885',
      doi: '10.1007/s00339-020-04047-7',
      provenance: { source: 'Published figure shown on this page', license: 'CC BY 4.0', validation_status: 'draft' },
    },
  },
};

export const publishedFigureFor = (slug: string): PublishedFigure | undefined =>
  Object.prototype.hasOwnProperty.call(FIGURES, slug) ? FIGURES[slug] : undefined;

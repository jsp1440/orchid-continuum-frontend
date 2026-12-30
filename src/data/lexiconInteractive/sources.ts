import type { InteractiveSource } from './types';

const CC_BY_4 = { license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
const CC_BY_3 = { license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/' };

function paper(
  id: string,
  license: { license: string; licenseUrl: string },
  record: { title: string; authors: string[]; year: number; journal: string; doi: string; pmcid: string; summary: string },
): InteractiveSource {
  const { pmcid, ...rest } = record;
  return {
    id,
    ...rest,
    ...license,
    url: `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`,
    evidence_type: 'Open-access research paper',
    provenance: { license: license.license, source: `PubMed Central ${pmcid}` },
  };
}

/** Licences were read from each paper's own rights statement. */
export const interactiveSources: InteractiveSource[] = [
  paper('chen-2021', CC_BY_4, {
    title: 'The pollination of Habenaria rhodocheila (Orchidaceae) in South China: When butterflies take sides',
    authors: ['Chen XH', 'Tan SL', 'Liang YL', 'Huang L', 'Xiao HW', 'Luo HL', 'Xiong DJ', 'Yang BY', 'Ren ZX'],
    year: 2021, journal: 'Ecology and Evolution 11', doi: '10.1002/ece3.7242', pmcid: 'PMC7981216',
    summary: 'Used here for the whole step-by-step example: field observations, the rostellar lobe experiment, two figures and the field video.',
  }),
  paper('gamisch-2013', CC_BY_4, {
    title: 'Histological and Micro-CT Evidence of Stigmatic Rostellum Receptivity Promoting Auto-Pollination in the Madagascan Orchid Bulbophyllum bicoloratum',
    authors: ['Gamisch A', 'Staedler YM', 'Schönenberger J', 'Fischer GA', 'Comes HP'],
    year: 2013, journal: 'PLoS ONE 8', doi: '10.1371/journal.pone.0072688', pmcid: 'PMC3742538',
    summary: 'Used here for the two usual functions of the rostellum, for one orchid that breaks the rule, and for the micro-CT videos.',
  }),
  paper('lanzino-2022', CC_BY_4, {
    title: 'Pollinaria Reconfiguration Mechanism of Widespread Euro-Mediterranean Orchids: The Effects of Increasing Air Temperature',
    authors: ['Lanzino M', 'Palermo AM', 'Pellegrino G'],
    year: 2022, journal: 'Plants 11', doi: '10.3390/plants11101327', pmcid: 'PMC9145125',
    summary: 'Used here for the parts of a pollinarium and for how it bends after removal, in species other than Habenaria rhodocheila.',
  }),
  paper('valencia-nieto-2018', CC_BY_4, {
    title: 'Anther development in tribe Epidendreae: orchids with contrasting pollination syndromes',
    authors: ['Valencia-Nieto B', 'Sosa V', 'Márquez-Guzmán J'],
    year: 2018, journal: 'PeerJ 6: e4383', doi: '10.7717/peerj.4383', pmcid: 'PMC5833465',
    summary: 'Used here for the meaning of caudicle and for electron micrographs of pollinia, caudicles and rostellum.',
  }),
  paper('bateman-rudall-2023', CC_BY_4, {
    title: 'Morphological Continua Make Poor Species: Genus-Wide Morphometric Survey of the European Bee Orchids (Ophrys L.)',
    authors: ['Bateman RM', 'Rudall PJ'],
    year: 2023, journal: 'Biology 12: 136', doi: '10.3390/biology12010136', pmcid: 'PMC9855528',
    summary: 'Used here for the column as one joined male and female structure, and for a labelled electron micrograph of an Ophrys column.',
  }),
  paper('rudall-2013', CC_BY_3, {
    title: 'Organ homologies in orchid flowers re-interpreted using the Musk Orchid as a model',
    authors: ['Rudall PJ', 'Perl CD', 'Bateman RM'],
    year: 2013, journal: 'PeerJ 1: e26', doi: '10.7717/peerj.26', pmcid: 'PMC3628842',
    summary: 'Used here for where the rostellum comes from in the musk orchid, and for electron micrographs of its column.',
  }),
];

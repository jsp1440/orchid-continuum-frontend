import type { ConceptSet, InteractiveConcept, PrototypeTerm } from './types';

const draftTerm = (
  slug: string, term: string, category: PrototypeTerm['category'], definition: string,
  synonyms: string[], related: string[], evidence: PrototypeTerm['evidence'],
): PrototypeTerm => ({
  id: `prototype-${slug}`, slug, preferred_term: term, category, quick_definition: definition, synonyms,
  related_terminology: related, evidence, review_state: 'draft', certainty_summary: 'literature_review_pending', maturity: [],
  source_system: 'Interactive reference prototype',
  provenance: { source: 'Drafted for the interactive prototype from the cited paper', validation_status: 'draft', confidence: 'not_assessed' },
});

/** The Lexicon has no record for these yet. A Lexicon record with the same slug always wins. */
export const prototypeTerms: PrototypeTerm[] = [
  draftTerm('pollination', 'Pollination', 'Pollination Biology',
    'The arrival of pollen on a receptive stigma. In most orchids an animal does the work: it carries pollinia away from one flower and leaves pollen on the stigma of another.',
    [], ['Pollinium / Pollinia', 'Column / Gynostemium', 'Rostellum', 'Stigma', 'Pollination syndrome', 'Deceptive pollination'],
    [{ sourceId: 'bateman-rudall-2023', locator: 'Introduction 1.1, on bee orchids', quote: 'collecting at least one of the two pollinaria from one flower and soon depositing it on the stigma of another flower' }]),
  draftTerm('pollinarium', 'Pollinarium', 'Reproductive Biology',
    'The whole unit that a pollinator carries away: pollinium, stalk and sticky pad together.',
    ['pollinaria'], ['Pollinium / Pollinia', 'Caudicle', 'Viscidium'],
    [{ sourceId: 'lanzino-2022', locator: 'Introduction', quote: 'The pollinium, caudicle and viscidium form the pollinarium' }]),
  draftTerm('viscidium', 'Viscidium', 'Floral Morphology',
    'The sticky pad that fixes a pollinarium to a visiting animal.',
    ['viscidia'], ['Rostellum', 'Caudicle', 'Pollinium / Pollinia', 'Pollinarium'],
    [{ sourceId: 'lanzino-2022', locator: 'Introduction', quote: 'connects the pollinium to a sticky pad (the viscidium)' }]),
  draftTerm('caudicle', 'Caudicle', 'Floral Morphology',
    'A slender extension of a pollinium, formed inside the anther, that attaches it to the viscidium or directly to the pollinator.',
    ['caudicles'], ['Pollinium / Pollinia', 'Viscidium', 'Pollinarium'],
    [{ sourceId: 'valencia-nieto-2018', locator: 'Introduction', quote: 'produced within the anther and by which the pollinia attach to the viscidium or to pollinators' }]),
];

export const interactiveConcepts: InteractiveConcept[] = [
  {
    slug: 'pollination',
    takeaway: 'In orchids, pollination is a hand-over. The column presents the pollinia, the rostellum helps place them on the visitor, and the next flower’s stigma receives them.',
    evidence: [{ sourceId: 'chen-2021', locator: 'Results' }],
    exception: { text: 'Some orchids pollinate themselves. In self-pollinating plants of Bulbophyllum bicoloratum, the pollinia slide onto the rostellum and pollen tubes grow through it.', evidence: [{ sourceId: 'gamisch-2013', locator: 'Abstract' }] },
    plateIds: ['fig-chen-1', 'OC-PLATE-068', 'fig-chen-4'], sequenceIds: ['habenaria-butterfly'], mediaIds: ['video-habenaria'],
  },
  {
    slug: 'pollinium',
    takeaway: 'A pollinium lets one visit move a whole mass of pollen. It travels with the structures that attach it to the visitor.',
    evidence: [{ sourceId: 'lanzino-2022', locator: 'Introduction' }],
    exception: { text: 'In H. rhodocheila the pollinia are friable, which means they crumble easily. The number and shape of pollinia differ between genera.', evidence: [{ sourceId: 'chen-2021', locator: 'Abstract', quote: 'a species with friable pollinia' }] },
    plateIds: ['OC-PLATE-006', 'fig-chen-1', 'PROPOSED-N05', 'fig-valencia-6', 'PROPOSED-N21', 'fig-lanzino-2'], sequenceIds: ['habenaria-butterfly'], mediaIds: ['video-habenaria'],
  },
  {
    slug: 'column',
    takeaway: 'The column brings the male and female parts together in one structure. A visitor pressed against it can touch both.',
    evidence: [{ sourceId: 'bateman-rudall-2023', locator: 'Introduction', quote: 'a single unified structure, the gynostemium' }],
    exception: { text: 'Columns differ a great deal. Compare the generic drawing with the electron micrograph of a bee orchid.', evidence: [{ sourceId: 'bateman-rudall-2023', locator: 'Figures 2 and 4' }] },
    plateIds: ['OC-PLATE-005', 'fig-bateman-2', 'fig-chen-4', 'fig-rudall-5'], sequenceIds: ['habenaria-butterfly'], mediaIds: ['ct-bulbophyllum-rotation', 'ct-bulbophyllum-section'],
  },
  {
    slug: 'rostellum',
    takeaway: 'The rostellum usually does two jobs: it keeps the flower’s own pollen off its stigma, and it helps fix the pollinia to the visitor.',
    evidence: [
      { sourceId: 'gamisch-2013', locator: 'Abstract', quote: 'separates the anther(s) from the stigma and thus commonly prevents auto-pollination' },
      { sourceId: 'gamisch-2013', locator: 'Introduction', quote: 'its second main function is to anchor the pollinia firmly on the pollinating vector' },
    ],
    exception: { text: 'In self-pollinating plants of Bulbophyllum bicoloratum, the rostellum itself acts as a stigma. Where the rostellum comes from is still debated.', evidence: [{ sourceId: 'gamisch-2013', locator: 'Abstract and Introduction' }] },
    plateIds: ['fig-chen-4', 'OC-PLATE-005', 'fig-rudall-5', 'fig-valencia-6'], sequenceIds: ['habenaria-butterfly'], mediaIds: ['ct-bulbophyllum-section', 'ct-bulbophyllum-rotation'],
  },
  {
    slug: 'viscidium', takeaway: 'The viscidium decides where the pollen rides. In Habenaria rhodocheila it lands between the butterfly’s palpi.',
    evidence: [{ sourceId: 'chen-2021', locator: 'Results' }],
    plateIds: ['fig-chen-1', 'OC-PLATE-006', 'PROPOSED-N05'], sequenceIds: ['habenaria-butterfly'], mediaIds: [],
  },
  {
    slug: 'caudicle', takeaway: 'The caudicle is a stalk that can move. As it dries, it turns the pollinium towards the next stigma.',
    evidence: [{ sourceId: 'chen-2021', locator: 'Discussion' }],
    plateIds: ['OC-PLATE-006', 'PROPOSED-N21', 'fig-lanzino-2', 'fig-valencia-6'], sequenceIds: ['habenaria-butterfly'], mediaIds: [],
  },
  {
    slug: 'pollinarium', takeaway: 'Use “pollinium” for the pollen mass and “pollinarium” for the whole unit with its stalk and sticky pad.',
    evidence: [{ sourceId: 'lanzino-2022', locator: 'Introduction and Figure 1' }],
    plateIds: ['PROPOSED-N05', 'fig-bateman-2', 'PROPOSED-N21', 'fig-lanzino-2'], sequenceIds: ['habenaria-butterfly'], mediaIds: [],
  },
  {
    slug: 'stigma', takeaway: 'The stigma receives the pollen. Habenaria has two separate stigma lobes, one on each side.',
    evidence: [{ sourceId: 'chen-2021', locator: 'Introduction', quote: 'characterized by two separate stigmatic lobes' }],
    plateIds: ['OC-PLATE-005', 'fig-chen-4', 'fig-bateman-2'], sequenceIds: ['habenaria-butterfly'], mediaIds: ['ct-bulbophyllum-section'],
  },
];

export const conceptSets: ConceptSet[] = [
  {
    id: 'pollen-transfer', title: 'Four ideas, one event', lead: 'Tap a term to open it, or a link to see how two of them connect.',
    nodes: [{ slug: 'column', x: 14, y: 50 }, { slug: 'rostellum', x: 50, y: 17 }, { slug: 'pollinium', x: 50, y: 83 }, { slug: 'pollination', x: 86, y: 50 }],
    edges: [
      { from: 'column', to: 'rostellum', verb: 'includes', explanation: 'The rostellum is a projecting part of the column. It sits between the anther and the stigma.', evidence: [{ sourceId: 'gamisch-2013', locator: 'Abstract', quote: 'a projecting part of the gynostemium in orchid flowers' }] },
      { from: 'column', to: 'pollinium', verb: 'holds', explanation: 'The anther on the column holds the pollinia until a visitor pulls them out.', evidence: [{ sourceId: 'bateman-rudall-2023', locator: 'Figure 2B' }] },
      { from: 'rostellum', to: 'pollinium', verb: 'places', explanation: 'In Habenaria rhodocheila, the rostellar lobe steers the pollinia to the space between the butterfly’s palpi. Without the lobe they stick to its eyes.', evidence: [{ sourceId: 'chen-2021', locator: 'Results and Figure 4' }] },
      { from: 'rostellum', to: 'pollination', verb: 'affects', explanation: 'With the lobe removed, 70% of flowers received pollen, compared with 83% of intact flowers. In many orchids the rostellum also keeps the flower’s own pollen off its stigma.', evidence: [{ sourceId: 'chen-2021', locator: 'Results' }, { sourceId: 'gamisch-2013', locator: 'Abstract' }] },
      { from: 'pollinium', to: 'pollination', verb: 'delivers', explanation: 'Pollination happens when a carried pollinium leaves pollen on a stigma.', evidence: [{ sourceId: 'chen-2021', locator: 'Results' }] },
    ],
  },
];

import { INTERACTIVE_ASSET_ROOT as ROOT, type InteractivePlate, type PlateHotspot } from './types';

const DRAFT_PROVENANCE = {
  ai_generation_disclosure: 'AI-assisted original drawing based on cited references. Not a photograph. Not to scale.',
  license: 'Licence not yet chosen by the owner',
  validation_status: 'draft' as const,
};

const spot = (label: string, x: number, y: number, slug?: string, note?: string): PlateHotspot => ({
  id: `${label}-${Math.round(x)}-${Math.round(y)}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label, x, y, slug, note,
});

function draftPlate(
  id: string,
  plate: Pick<InteractivePlate, 'title' | 'caption' | 'alt_text' | 'hotspots' | 'sourceIds' | 'limits'>,
): InteractivePlate {
  return {
    id, ...plate, origin: 'draft_plate', kind: 'ai_assisted_illustration', media_type: 'interactive_diagram',
    status: 'awaiting_review', provenance: DRAFT_PROVENANCE, width: 1600, height: 1200,
    url: `${ROOT}/draft-plates/${id}.svg`, unlabelled_url: `${ROOT}/draft-plates/${id}_unlabelled.svg`, unlabelled_box: { y: 96, height: 904 },
  };
}

function publishedFigure(
  id: string, file: string, width: number, height: number, license: string, credit: string,
  plate: Pick<InteractivePlate, 'title' | 'caption' | 'alt_text' | 'hotspots' | 'sourceIds' | 'limits'>,
): InteractivePlate {
  return {
    id, ...plate, origin: 'published_figure', kind: 'annotated_photograph', media_type: 'annotated_photo',
    status: 'available', url: `${ROOT}/figures/${file}`, width, height,
    provenance: { license, illustrator_or_photographer: credit, citation: 'Figure shown whole and unaltered. The numbered markers are added by this page.' },
  };
}

export const interactivePlates: InteractivePlate[] = [
  draftPlate('OC-PLATE-005', {
    title: 'The column and its parts',
    caption: 'A generic column from the side, from the front, and with the anther cap lifted.',
    alt_text: 'Three drawings of an orchid column. The anther cap is at the tip, the rostellum is just below it, and the stigma is a hollow below the rostellum.',
    sourceIds: ['valencia-nieto-2018', 'rudall-2013'],
    limits: 'This is the cap-like anther found in many orchids. Habenaria, the example in the pollination steps, is built differently: it has no such cap and has two separate stigma lobes.',
    hotspots: [
      spot('Anther cap', 330, 305, 'anther-cap'), spot('Rostellum', 286, 411, 'rostellum', 'Between the anther and the stigma.'),
      spot('Stigma', 332, 490, 'stigma'), spot('Column', 380, 660, 'column'),
      spot('Anther cap', 830, 310, 'anther-cap'), spot('Rostellum', 874, 462, 'rostellum'), spot('Stigma', 846, 540, 'stigma'), spot('Column', 900, 760, 'column'),
      spot('Anther cap, lifted', 1350, 300, 'anther-cap'), spot('Clinandrium', 1258, 545, undefined, 'The hollow that holds the pollinia. No Lexicon record yet.'),
      spot('Pollinia', 1360, 560, 'pollinium'), spot('Rostellum', 1356, 636, 'rostellum'), spot('Stigma', 1352, 710, 'stigma'),
    ],
  }),
  draftPlate('OC-PLATE-006', {
    title: 'Pollinia and the stalks that carry them',
    caption: 'Pollinia alone, and pollinia joined to a sticky pad by a caudicle or a stipe.',
    alt_text: 'Four drawings: the four pollinia of Dendrobium, a Prasophyllum pollinarium, a Habenaria pollinium on one long caudicle, and a pollinarium with a stipe.',
    sourceIds: ['chen-2021', 'lanzino-2022', 'valencia-nieto-2018'],
    limits: 'Shapes show genus-level characters. Only panel C follows one species, Habenaria rhodocheila. How “stipe” relates to “hamulus” and “tegula” still needs an expert decision.',
    hotspots: [
      spot('Pollinium', 124, 440, 'pollinium'), spot('Pollinia, all four', 216, 608, 'pollinium'),
      spot('Pollinium', 513, 380, 'pollinium'), spot('Caudicle', 571, 540, 'caudicle'), spot('Stipe', 613, 690, undefined, 'A strap of cells that is not sticky. No Lexicon record yet.'), spot('Viscidium', 621, 800, 'viscidium'),
      spot('Pollinium', 1038, 350, 'pollinium', 'Habenaria rhodocheila.'), spot('Caudicle', 970, 596, 'caudicle'), spot('Viscidium', 934, 816, 'viscidium'),
      spot('Pollinia', 1339, 380, 'pollinium'), spot('Stipe', 1393, 620), spot('Viscidium', 1413, 800, 'viscidium'),
    ],
  }),
  draftPlate('OC-PLATE-068', {
    title: 'Pollen moves from flower to flower',
    caption: 'Habenaria rhodocheila and the swallowtail butterfly Papilio helenus, with a visitor that carries no pollinia for contrast.',
    alt_text: 'Four panels: an orange orchid flower, a butterfly head carrying two pollinia between its palps, a second flower with pollen on the stigma, and a butterfly head without pollinia.',
    sourceIds: ['chen-2021'],
    limits: 'The flower and the head are simplified and drawn at different scales. In the published photographs the viscidia sit at the tips of two arms, more clearly apart from the stigma lobes than drawn here.',
    hotspots: [
      spot('Pollinium', 198, 446, 'pollinium'), spot('Viscidium', 247, 494, 'viscidium'), spot('Lip', 250, 700, 'labellum'), spot('Spur', 242, 800, 'spur'),
      spot('Pollinium', 573, 430, 'pollinium', 'Now on the butterfly.'), spot('Viscidium', 615, 586, 'viscidium', 'Stuck between the palps.'),
      spot('Stigma with pollen', 1014, 510, 'stigma'),
    ],
  }),
  draftPlate('PROPOSED-N05', {
    title: 'Pollinarium with massulae and bursicle',
    caption: 'A pollinarium in place, taken out, and with its pollen packets enlarged. Modelled loosely on Ophrys.',
    alt_text: 'An Ophrys-like column with two pollinaria, one pollinarium taken out showing pollinium, caudicle and viscidium, and an enlarged pollinium made of many packets.',
    sourceIds: ['bateman-rudall-2023', 'rudall-2013'],
    limits: 'The number of pollen packets is schematic. “Bursicle” and “massula” are proposed terms, not yet approved for the Lexicon.',
    hotspots: [
      spot('Anther', 206, 410), spot('Bursicle', 238, 670, undefined, 'The pouch around the sticky disc. Proposed term.'), spot('Stigma', 320, 728, 'stigma'),
      spot('Pollinium', 860, 380, 'pollinium'), spot('Caudicle', 838, 690, 'caudicle'), spot('Viscidium', 850, 812, 'viscidium'), spot('Pollinarium', 752, 529, 'pollinarium', 'The whole unit.'),
      spot('Massula', 1268, 589, undefined, 'One packet of pollen. Proposed term.'),
    ],
  }),
  draftPlate('PROPOSED-N21', {
    title: 'Pollinarium bending after removal',
    caption: 'One pollinarium just after removal, then at 30, 90 and 160 seconds.',
    alt_text: 'Four frames of a pollinarium standing on an insect. The stalk bends step by step until the pollen mass points forward.',
    sourceIds: ['lanzino-2022'],
    limits: 'The times come from photographs of Ophrys sphegodes only. The angles are drawn, not measured.',
    hotspots: [spot('Pollinium', 160, 456, 'pollinium'), spot('Caudicle', 143, 700, 'caudicle'), spot('Viscidium', 160, 794, 'viscidium'), spot('Ready to touch a stigma', 1442, 659, 'stigma')],
  }),
  publishedFigure('fig-chen-4', 'chen-2021-fig4.jpg', 709, 709, 'CC BY 4.0', 'Chen et al. 2021, Figure 4', {
    title: 'The rostellar lobe of Habenaria rhodocheila',
    caption: 'Top: the natural flower, and pollinia between the palpi. Bottom: the lobe cut away, and the pollinium on the butterfly’s eye.',
    alt_text: 'Photographs of an orange Habenaria flower with and without its small central rostellar lobe, beside butterfly heads carrying pollinia in each case.',
    sourceIds: ['chen-2021'],
    limits: 'The arrow on panel (a) is the authors’. The markers for viscidium, stigma lobe and lip are this page’s reading of the photograph, using the authors’ labels in their Figure 1, and need an expert check.',
    hotspots: [
      spot('Median rostellar lobe', 173, 200, 'rostellum', 'It splits the entrance to the spur in two.'), spot('Viscidium', 216, 129, 'viscidium', 'At the tip of an arm.'),
      spot('Stigma lobe', 136, 240, 'stigma', 'One of two.'), spot('Lip', 170, 330, 'labellum'), spot('Pollinia between the palpi', 475, 105, 'pollinium'),
      spot('Lobe removed', 173, 532, 'rostellum'), spot('Pollinium stuck to the eye', 610, 590, 'pollinium'),
    ],
  }),
  publishedFigure('fig-chen-1', 'chen-2021-fig1.jpg', 709, 709, 'CC BY 4.0', 'Chen et al. 2021, Figure 1', {
    title: 'Habenaria rhodocheila and its butterflies',
    caption: 'The flower (b), one removed pollinium with its caudicle and viscidium (c), and swallowtail butterflies visiting and carrying pollinia.',
    alt_text: 'Nine photographs of the orange orchid Habenaria rhodocheila, a single removed pollinium, and the butterflies Papilio nephelus and Papilio helenus.',
    sourceIds: ['chen-2021'],
    limits: 'Letters on the photographs are the authors’: P pollinium, Vs viscidium, C caudicle, St stigma, L lip, Sp spur.',
    hotspots: [
      spot('Pollinium', 359, 27, 'pollinium', 'Still inside the anther.'), spot('Viscidium', 345, 56, 'viscidium'), spot('Stigma', 372, 68, 'stigma'), spot('Lip', 354, 125, 'labellum'), spot('Spur', 342, 221, 'spur'),
      spot('Pollinium, removed', 609, 39, 'pollinium'), spot('Caudicle', 538, 121, 'caudicle'), spot('Viscidium', 510, 214, 'viscidium'),
      spot('Pollinium on Papilio helenus', 578, 534, 'pollinium'),
    ],
  }),
  publishedFigure('fig-bateman-2', 'bateman-rudall-2023-fig2.jpg', 700, 468, 'CC BY 4.0', 'A: Richard Bateman. B: Paula Rudall. Bateman and Rudall 2023, Figure 2', {
    title: 'A bee orchid flower and its column under the electron microscope',
    caption: 'A: flower of Ophrys episcopalis. B: scanning electron micrograph of the column of Ophrys cretensis with its pollinaria.',
    alt_text: 'A pink and brown bee orchid flower with labels, beside a grey electron micrograph of a column showing two pollinaria above the stigma.',
    sourceIds: ['bateman-rudall-2023'],
    limits: 'The printed labels are the authors’. On panel B the figure prints “vd” for the viscidium.',
    hotspots: [
      spot('Column', 176, 176, 'column', 'Marked g, for gynostemium.'), spot('Pollinium', 560, 214, 'pollinium'), spot('Caudicle', 538, 285, 'caudicle'), spot('Viscidium', 510, 359, 'viscidium'),
      spot('Bursicle', 480, 376, undefined, 'The pouch around the viscidium. Proposed term.'), spot('Stigma', 477, 425, 'stigma'), spot('Pollinarium', 656, 283, 'pollinarium', 'Pollinium, caudicle and viscidium together.'),
    ],
  }),
  publishedFigure('fig-rudall-5', 'rudall-2013-fig5.jpg', 761, 956, 'CC BY 3.0', 'Rudall et al. 2013, Figure 5', {
    title: 'The rostellum of the musk orchid under the electron microscope',
    caption: 'Scanning electron micrographs of open flowers of Herminium monorchis. Panels B and C show the column.',
    alt_text: 'Grey electron micrographs of a small orchid flower, two views of its dissected column, and close-ups of its surfaces.',
    sourceIds: ['rudall-2013'],
    limits: 'In this species the rostellum is a small bulge between the two halves of the anther. It does not look like the one in Habenaria rhodocheila.',
    hotspots: [
      spot('Rostellum', 353, 462, 'rostellum', 'Marked ro by the authors.'), spot('Bursicle', 310, 477, undefined, 'Proposed term.'), spot('Lip', 260, 255, 'labellum'), spot('Anther', 178, 434),
    ],
  }),
  publishedFigure('fig-valencia-6', 'valencia-nieto-2018-fig6.jpg', 786, 994, 'CC BY 4.0', 'Valencia-Nieto et al. 2018, Figure 6', {
    title: 'Pollinia and caudicles in other orchids',
    caption: 'Scanning electron micrographs from the tribe Epidendreae, including Bletia purpurea (E) and Chysis bractescens (F).',
    alt_text: 'Fifteen grey electron micrographs of pollinia, caudicles and rostellum in different orchid species.',
    sourceIds: ['valencia-nieto-2018'],
    limits: 'Authors’ letters: p pollinium, cau caudicle, r rostellum, v viscidium, ac anther cap.',
    hotspots: [spot('Pollinium', 382, 245, 'pollinium', 'Bletia purpurea.'), spot('Caudicle', 639, 336, 'caudicle', 'Chysis bractescens.'), spot('Rostellum', 553, 372, 'rostellum', 'Chysis bractescens.')],
  }),
  publishedFigure('fig-lanzino-2', 'pollinaria-bending-2022-fig2.jpg', 774, 308, 'CC BY 4.0', 'Lanzino et al. 2022, Figure 2', {
    title: 'Real pollinaria bending on a toothpick',
    caption: 'Ophrys sphegodes at 0, 30, 90 and 160 seconds (A to D). Dactylorhiza sambucina at 0, 10, 15, 25 and 35 seconds (E to I).',
    alt_text: 'Nine small photographs of a yellow pollinarium on the end of a toothpick, bending forward over time.',
    sourceIds: ['lanzino-2022'],
    limits: 'These two species are not the butterfly-pollinated example in the step-by-step sequence.',
    hotspots: [spot('Ophrys, just removed', 69, 84, 'pollinarium'), spot('Ophrys, 160 s', 614, 94, 'pollinarium'), spot('Dactylorhiza, just removed', 58, 176, 'pollinarium'), spot('Dactylorhiza, 35 s', 695, 215, 'pollinarium')],
  }),
];

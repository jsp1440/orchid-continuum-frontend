import type { InteractiveSequence } from './types';

export const interactiveSequences: InteractiveSequence[] = [
  {
    id: 'habenaria-butterfly', scene: 'habenaria-butterfly', title: 'How a butterfly pollinates Habenaria rhodocheila', example: 'Habenaria rhodocheila with Papilio helenus and Papilio nephelus',
    lead: 'One orchid and its butterflies, as observed in the Jiulianshan mountains of South China.',
    steps: [
      {
        id: 'arrive', title: 'A butterfly lands on the lip',
        narration: 'A swallowtail butterfly comes for nectar and lands on the bright orange lip. In choice tests, the look of the flowers drew butterflies more than scent did.',
        slugs: ['labellum', 'spur'],
        evidence: [
          { sourceId: 'chen-2021', locator: 'Results', quote: 'During the pollination process, a butterfly landed on the lip' },
          { sourceId: 'chen-2021', locator: 'Abstract', quote: 'visual rather than olfactory cues provided the major stimuli for butterflies to locate these flowers' },
        ],
        schematicNote: 'The drawing is simplified and not to scale.',
      },
      {
        id: 'lobe', title: 'The rostellum splits the entrance',
        narration: 'A small triangular lobe of the rostellum stands in the middle of the spur entrance. The butterfly has to slide its tongue past it on the left or on the right.',
        slugs: ['rostellum', 'spur'],
        evidence: [{ sourceId: 'chen-2021', locator: 'Abstract', quote: 'This lobe divided the spur opening into two entrances' }],
      },
      {
        id: 'push', title: 'The head presses on the column',
        narration: 'The spur is about 41 mm long. The tongues of the two butterfly species average about 37 and 32 mm. To reach more nectar, the butterfly pushes its head against the column.',
        slugs: ['column', 'spur'],
        evidence: [{ sourceId: 'chen-2021', locator: 'Results', quote: 'both species pushed their heads against the column until the viscidia became attached to the region between their palpi' }],
      },
      {
        id: 'stick', title: 'The viscidium sticks',
        narration: 'A sticky viscidium touches the head and holds on between the palpi, the two short feelers beside the tongue. In this flower each pollinium has its own caudicle and viscidium.',
        slugs: ['viscidium', 'caudicle', 'pollinium'],
        evidence: [{ sourceId: 'chen-2021', locator: 'Results and Figure 1' }],
      },
      {
        id: 'withdraw', title: 'The pollinium leaves with the butterfly',
        narration: 'When the butterfly backs out, it pulls the pollinium from the anther by its caudicle. Because it feeds from one side, usually only one of the two pollinia leaves at a time.',
        slugs: ['pollinium', 'caudicle', 'pollinarium'],
        evidence: [{ sourceId: 'chen-2021', locator: 'Discussion', quote: 'only one of the two pollinia are removed at a time' }],
        schematicNote: 'The authors take the “one at a time” point from studies of related orchids and apply it to this species.',
      },
      {
        id: 'reposition', title: 'The caudicle dries and moves the pollen',
        narration: 'On the butterfly, the caudicle dries and swings the pollinium into line with a stigma.',
        slugs: ['caudicle', 'pollinium', 'stigma'],
        evidence: [
          { sourceId: 'chen-2021', locator: 'Discussion', quote: 'caudicles dried and re‐position the pollinia towards stigmatic surfaces' },
          { sourceId: 'lanzino-2022', locator: 'Results', quote: 'bent forward through an arc of 30–120°' },
        ],
        schematicNote: 'The angle drawn is illustrative. The measured arc is from other European orchids; no angle or time is given for this species.',
      },
      {
        id: 'deposit', title: 'Pollen reaches the next stigma',
        narration: 'At another flower, the pollinium meets a stigma lobe and leaves pollen there. That is pollination. Flowers bagged to keep insects out set no fruit; 83% of the flowers left open did.',
        slugs: ['stigma', 'pollination'],
        evidence: [
          { sourceId: 'chen-2021', locator: 'Results', quote: 'Both bagged intact flowers and emasculated (anthers removed) flowers failed to produce fruits' },
          { sourceId: 'chen-2021', locator: 'Results', quote: 'The fruit set of naturally pollinated, butterfly visited, flowers was 83.33%.' },
        ],
        schematicNote: 'The next flower may be on the same plant. The authors found that such self-pollination was common here.',
      },
      {
        id: 'experiment', title: 'What if the rostellar lobe is cut away?',
        narration: 'The researchers removed the lobe from 30 flowers. Pollinia then stuck to the butterfly’s eyes, not between the palpi. More flowers lost a pollinium, but fewer flowers received pollen. The rostellum helps place the pollinia where they can be delivered.',
        slugs: ['rostellum', 'pollinium', 'pollination'],
        evidence: [{ sourceId: 'chen-2021', locator: 'Results and Figure 4', quote: 'the pollinium removal rate (86.66%) was higher than in the controls (75.30%)' }],
        schematicNote: 'This experiment counted pollinium removal and pollen deposition only. It does not show an effect on fruit or seed. The 83% fruit set in the previous step is a separate measurement.',
      },
    ],
  },
];

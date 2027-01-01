import { INTERACTIVE_ASSET_ROOT as ROOT, type InteractiveMedia } from './types';

export const interactiveMedia: InteractiveMedia[] = [
  {
    id: 'video-habenaria', kind: 'video', title: 'A swallowtail visits Habenaria rhodocheila',
    url: `${ROOT}/media/habenaria-visit.mp4`, poster: `${ROOT}/media/habenaria-visit.jpg`, taxon: 'Habenaria rhodocheila',
    description: 'Field video of the visit shown in the step-by-step sequence. The pollinia are too small to follow at this distance.',
    sourceId: 'chen-2021', figure: 'Video S1', credit: 'Chen et al. 2021', modifications: 'Resized and compressed; sound removed.',
  },
  {
    id: 'ct-bulbophyllum-rotation', kind: 'micro_ct', title: 'A whole flower in micro-CT, turning',
    url: `${ROOT}/media/bulbophyllum-ct-rotation.mp4`, poster: `${ROOT}/media/bulbophyllum-ct-rotation.jpg`, taxon: 'Bulbophyllum bicoloratum',
    description: 'A 3D X-ray model of a flower about 4 by 6 mm. The column stands in the centre above the hinged lip.',
    sourceId: 'gamisch-2013', figure: 'Video S1', credit: 'Gamisch et al. 2013', modifications: 'Resized and compressed; sound removed.',
  },
  {
    id: 'ct-bulbophyllum-section', kind: 'micro_ct', title: 'The same flower, cut lengthways',
    url: `${ROOT}/media/bulbophyllum-ct-section.mp4`, poster: `${ROOT}/media/bulbophyllum-ct-section.jpg`, taxon: 'Bulbophyllum bicoloratum',
    description: 'The section passes through the middle of the column, the pollinia, the rostellum and the stigma of a self-pollinating plant.',
    sourceId: 'gamisch-2013', figure: 'Video S2', credit: 'Gamisch et al. 2013', modifications: 'Resized and converted to MP4; sound removed.',
  },
];

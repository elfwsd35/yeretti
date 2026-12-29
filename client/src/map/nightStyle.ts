import type {
  ExpressionSpecification,
  LineLayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';

const TILES = 'https://tiles.openfreemap.org/planet';

const COLORS = {
  farLand: '#0c111b', // Same as the globe, so the handover is invisible.
  nearLand: '#080b12',
  water: '#04070e',
  building: '#0d121b',
  park: '#070c0f',
  sideStreet: 'rgb(226, 132, 52)',
  mainStreet: 'rgb(255, 204, 110)',
  glow: 'rgb(255, 164, 72)',
  lamp: 'rgb(255, 224, 170)',
};

const MAIN: ExpressionSpecification = [
  'match',
  ['get', 'class'],
  ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'],
  true,
  false,
];
const SIDE: ExpressionSpecification = [
  'match',
  ['get', 'class'],
  ['minor', 'busway'],
  true,
  false,
];

/** Value per zoom level, growing smoothly in between. */
function byZoom(...stops: [zoom: number, value: number][]): ExpressionSpecification {
  return ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()] as never;
}

function street(
  id: string,
  filter: ExpressionSpecification,
  minzoom: number,
  paint: LineLayerSpecification['paint'],
): LineLayerSpecification {
  return {
    id,
    type: 'line',
    source: 'streets',
    'source-layer': 'transportation',
    filter,
    minzoom,
    // Round corners on a blurred line leave rays of light, so the glows get plain ones.
    layout: id.endsWith('glow')
      ? { 'line-cap': 'butt', 'line-join': 'miter' }
      : { 'line-cap': 'round', 'line-join': 'round' },
    paint,
  };
}

/**
 * As in the reference, every street is painted twice: a blurred glow
 * and the street itself on top.
 */
export const nightStyle: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  sources: { streets: { type: 'vector', url: TILES } },
  layers: [
    {
      id: 'land',
      type: 'background',
      paint: {
        'background-color': [
          'interpolate',
          ['linear'],
          ['zoom'],
          6,
          COLORS.farLand,
          11,
          COLORS.nearLand,
        ],
      },
    },
    {
      id: 'parks',
      type: 'fill',
      source: 'streets',
      'source-layer': 'landcover',
      minzoom: 11,
      filter: ['match', ['get', 'class'], ['grass', 'wood'], true, false],
      paint: { 'fill-color': COLORS.park },
    },
    {
      id: 'buildings',
      type: 'fill',
      source: 'streets',
      'source-layer': 'building',
      minzoom: 13,
      paint: { 'fill-color': COLORS.building, 'fill-opacity': byZoom([13, 0], [14.5, 1]) },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'streets',
      'source-layer': 'water',
      paint: { 'fill-color': COLORS.water },
    },
    street('side-glow', SIDE, 13, {
      'line-color': COLORS.sideStreet,
      'line-width': byZoom([13, 4], [15, 20]),
      'line-blur': byZoom([13, 2], [15, 10]),
      'line-opacity': byZoom([13, 0], [14.5, 0.2]),
    }),
    street('main-glow', MAIN, 5, {
      'line-color': COLORS.glow,
      'line-width': byZoom([5, 4], [15, 30]),
      'line-blur': byZoom([5, 2], [15, 15]),
      'line-opacity': 0.18,
    }),
    street('side', SIDE, 12, {
      'line-color': COLORS.sideStreet,
      'line-width': byZoom([12, 0.4], [15, 2.4], [17, 4]),
      'line-opacity': byZoom([12, 0], [14, 0.62]),
    }),
    street('main', MAIN, 4, {
      'line-color': COLORS.mainStreet,
      'line-width': byZoom([5, 0.7], [11, 1.4], [15, 3.4], [17, 6]),
      'line-opacity': byZoom([5, 0.45], [9, 0.7], [13, 0.95]),
    }),
    {
      // A circle layer on lines draws one dot per corner, which lands on the crossings.
      id: 'lamps',
      type: 'circle',
      source: 'streets',
      'source-layer': 'transportation',
      minzoom: 14,
      filter: SIDE,
      paint: {
        'circle-color': COLORS.lamp,
        'circle-radius': byZoom([14, 0.9], [15, 2], [17, 3.2]),
        'circle-opacity': byZoom([14, 0], [15, 0.85]),
      },
    },
  ],
};

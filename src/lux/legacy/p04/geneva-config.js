/**
 * Genève Noël 360 – central scene configuration.
 *
 * Everything the scene needs to know about WHERE and WHAT lives here, apart
 * from the rendering code:
 *   - IMAGE          the hero panorama and its natural size
 *   - STATUS_META    operational status vocabulary and colours
 *   - INSTALLATIONS  stable ids, normalised marker coordinates, demo data
 *   - JET_DEAU       colour / brightness state of the fountain overlay
 *
 * Marker coordinates are NORMALISED (0..1) over the panorama:
 *   x = 0 left edge, 1 right edge; y = 0 top edge, 1 bottom edge.
 * The image is AI-generated, so positions are visually estimated.
 * To move a marker, edit its `x` / `y` here – no rendering code to touch.
 */

export const IMAGE = {
  src: '/aiux/geneva-noel-360/public/images/geneva-christmas-panorama.png',
  width: 1672,
  height: 941,
  // Highest zoom before the source resolution becomes obviously soft.
  // Raise it when a higher-resolution panorama replaces the current one.
  maxZoom: 3
};

/**
 * Map configuration (M1). Edit these to retune the geographical scene.
 * Camera preset approximates OverallViewMain.jpeg: a lake-side oblique view
 * looking south-south-east over the Rade towards the Rhône bridges and the
 * Old Town, with the Jet d'Eau on the left and the Salève on the right.
 * Installation lat/lng come from OpenStreetMap (Nominatim / Overpass).
 */
export const MAP = {
  styleName: 'Genève Noël 360 – night',
  vectorTiles: 'https://tiles.openfreemap.org/planet',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  terrainTiles: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',
  maxBounds: [[6.105, 46.178], [6.195, 46.235]],
  minZoom: 12.6,
  maxZoom: 19.2,
  terrainExaggeration: 1.15
};

export const CAMERA_PRESET = {
  center: [6.1492, 46.2048],
  zoom: 15.0,
  pitch: 62,
  bearing: 150,
  padding: {top: 60, bottom: 110, left: 0, right: 0}
};

export const SCHEDULE = {
  timeZone: 'Europe/Zurich',
  // Hours of operation represented by the demo energy numbers.
  fullCycleHours: 6.25,
  remainingHours: 2.75
};

/** Status vocabulary. `rank` orders legend and summaries. */
export const STATUS_META = {
  operational: {label: 'Operational', colour: '#3ddc97', rank: 0},
  'show-active': {label: 'Show active', colour: '#62d8ff', rank: 1},
  degraded: {label: 'Degraded', colour: '#ffb547', rank: 2},
  offline: {label: 'Offline', colour: '#ff5d6c', rank: 3},
  standby: {label: 'Standby', colour: '#a8a4ff', rank: 4}
};

/**
 * Fountain overlay. Future workflows can change colour and brightness through
 * the state store; the scene only reads these values.
 * `box` is the plume bounding box in normalised coordinates (centre + size).
 */
export const JET_DEAU = {
  colour: '#fff3d6',
  brightness: 0.55,
  pulse: true,
  box: {cx: 0.1425, cy: 0.507, w: 0.045, h: 0.54, tilt: 5.3}
};

/**
 * Installations.
 *  nominalKw  rated demand when fully operating
 *  powerKw    current live demand (baseline; the scene adds a tiny drift)
 *  todayKwh   energy consumed so far today (the scene keeps accumulating)
 *  illumination.level   0..1 visual brightness, INDEPENDENT of `status`
 *  illumination.glow    warm bloom strength 0..1 (restrained by design)
 *  focusZoom  zoom used when the installation is selected
 */
export const INSTALLATIONS = [
  {
    id: 'GN-001', lat: 46.20738, lng: 6.155889, poolRadiusM: 90, mapZoom: 16.8, labelOverview: true, name: "Jet d'Eau", district: 'Rade', category: 'Landmark lighting',
    x: 0.140, y: 0.400, focusZoom: 2.1, status: 'show-active',
    illumination: {level: 1, glow: 0.55, radius: 0.12},
    devices: {total: 42, online: 42}, nominalKw: 34, powerKw: 34, todayKwh: 112,
    description: 'Fountain floodlighting with the evening light-and-water show.',
    lastEvent: 'Evening show started 17:30'
  },
  {
    id: 'GN-002', lat: 46.20631, lng: 6.14832, poolRadiusM: 110, mapZoom: 16.6, labelOverview: true, name: 'Pont du Mont-Blanc', district: 'Rade', category: 'Bridge lighting',
    x: 0.520, y: 0.535, focusZoom: 2.3, status: 'show-active',
    illumination: {level: 1, glow: 0.5, radius: 0.16},
    devices: {total: 64, online: 64}, nominalKw: 26, powerKw: 26, todayKwh: 88,
    description: 'Garlands and flag lighting across the bridge, synchronised with the show.',
    lastEvent: 'Show scene 2 of 5 running'
  },
  {
    id: 'GN-003', lat: 46.20578, lng: 6.14681, poolRadiusM: 70, mapZoom: 17.0, labelOverview: false, name: 'Pont des Bergues', district: 'Les Bergues', category: 'Bridge lighting',
    x: 0.405, y: 0.415, focusZoom: 2.5, status: 'operational',
    illumination: {level: 1, glow: 0.4, radius: 0.1},
    devices: {total: 28, online: 28}, nominalKw: 14, powerKw: 14, todayKwh: 47.5,
    description: 'Warm white arches over the Rhône.',
    lastEvent: 'Switched on 16:45'
  },
  {
    id: 'GN-004', lat: 46.20895, lng: 6.14997, poolRadiusM: 120, mapZoom: 16.4, labelOverview: false, name: 'Quai du Mont-Blanc', district: 'Pâquis', category: 'Quayside lighting',
    x: 0.255, y: 0.500, focusZoom: 2.3, status: 'operational',
    illumination: {level: 1, glow: 0.45, radius: 0.14},
    devices: {total: 52, online: 52}, nominalKw: 22, powerKw: 22, todayKwh: 74,
    description: 'Lit trees and façade accents along the lakefront promenade.',
    lastEvent: 'All circuits healthy'
  },
  {
    id: 'GN-005', lat: 46.2043, lng: 6.1524, poolRadiusM: 90, mapZoom: 16.8, labelOverview: false, name: 'Jardin Anglais', district: 'Rive gauche', category: 'Park illumination',
    x: 0.640, y: 0.545, focusZoom: 2.4, status: 'operational',
    illumination: {level: 1, glow: 0.4, radius: 0.12},
    devices: {total: 36, online: 36}, nominalKw: 18, powerKw: 18, todayKwh: 61,
    description: 'Illuminated trees and paths beside the lake.',
    lastEvent: 'All circuits healthy'
  },
  {
    id: 'GN-006', lat: 46.20362, lng: 6.15002, poolRadiusM: 85, mapZoom: 17.0, labelOverview: true, name: 'Rue du Rhône', district: 'Rive gauche', category: 'Street illumination',
    x: 0.665, y: 0.425, focusZoom: 2.6, status: 'degraded',
    illumination: {level: 0.65, glow: 0.4, radius: 0.11},
    devices: {total: 48, online: 41}, nominalKw: 24, powerKw: 17.5, todayKwh: 70,
    description: 'Overhead light curtains. Seven controllers unreachable, one section dimmed.',
    lastEvent: '7 controllers lost 18:02',
    dispatch: {team: 'Facilities team 1', eta: 'On site in 12 min'}
  },
  {
    id: 'GN-007', lat: 46.203362, lng: 6.147851, poolRadiusM: 55, mapZoom: 17.4, labelOverview: true, name: 'Place du Molard', district: 'Rive gauche', category: 'Square illumination',
    x: 0.600, y: 0.455, focusZoom: 2.8, status: 'degraded',
    illumination: {level: 0.7, glow: 0.35, radius: 0.08},
    devices: {total: 20, online: 17}, nominalKw: 11, powerKw: 8, todayKwh: 33,
    description: 'Square garlands. Three nodes report intermittent connectivity.',
    lastEvent: '3 nodes intermittent 17:48'
  },
  {
    id: 'GN-008', lat: 46.203304, lng: 6.146422, poolRadiusM: 55, mapZoom: 17.4, labelOverview: false, name: 'Rue du Marché', district: 'Rive gauche', category: 'Street illumination',
    x: 0.545, y: 0.385, focusZoom: 2.7, status: 'operational',
    illumination: {level: 1, glow: 0.35, radius: 0.08},
    devices: {total: 18, online: 18}, nominalKw: 9, powerKw: 9, todayKwh: 30.5,
    description: 'Pedestrian street garlands.',
    lastEvent: 'All circuits healthy'
  },
  {
    id: 'GN-009', lat: 46.20334, lng: 6.14312, poolRadiusM: 70, mapZoom: 17.2, labelOverview: false, name: 'Rue de la Corraterie', district: 'Vieille-Ville', category: 'Street illumination',
    x: 0.760, y: 0.470, focusZoom: 2.7, status: 'offline',
    illumination: {level: 0, glow: 0.3, radius: 0.1},
    devices: {total: 22, online: 0}, nominalKw: 10, powerKw: 0.3, todayKwh: 17,
    description: 'Gateway unreachable since 17:21. Lighting is down.',
    lastEvent: 'Gateway lost 17:21',
    dispatch: {team: 'Facilities team 2', eta: 'Dispatched 17:26'}
  },
  {
    id: 'GN-010', lat: 46.20216, lng: 6.14523, poolRadiusM: 55, mapZoom: 17.4, labelOverview: false, name: 'Grand-Rue', district: 'Vieille-Ville', category: 'Street illumination',
    x: 0.700, y: 0.345, focusZoom: 2.8, status: 'operational',
    illumination: {level: 1, glow: 0.35, radius: 0.07},
    devices: {total: 26, online: 26}, nominalKw: 12, powerKw: 12, todayKwh: 40.5,
    description: 'Old Town street garlands.',
    lastEvent: 'All circuits healthy'
  },
  {
    id: 'GN-011', lat: 46.20318, lng: 6.14406, poolRadiusM: 50, mapZoom: 17.4, labelOverview: false, name: 'Rue de la Cité', district: 'Vieille-Ville', category: 'Street illumination',
    x: 0.745, y: 0.395, focusZoom: 2.8, status: 'operational',
    illumination: {level: 1, glow: 0.35, radius: 0.07},
    devices: {total: 16, online: 16}, nominalKw: 8, powerKw: 8, todayKwh: 27,
    description: 'Narrow-street light strings.',
    lastEvent: 'All circuits healthy'
  },
  {
    id: 'GN-012', lat: 46.200322, lng: 6.149136, poolRadiusM: 55, mapZoom: 17.4, labelOverview: false, name: 'Place du Bourg-de-Four', district: 'Vieille-Ville', category: 'Square illumination',
    x: 0.790, y: 0.340, focusZoom: 2.8, status: 'operational',
    illumination: {level: 1, glow: 0.35, radius: 0.07},
    devices: {total: 18, online: 18}, nominalKw: 9, powerKw: 9, todayKwh: 30,
    description: 'The oldest square in the city, lit around the fountain.',
    lastEvent: 'All circuits healthy'
  },
  {
    id: 'GN-013', lat: 46.201085, lng: 6.148499, poolRadiusM: 60, mapZoom: 17.2, labelOverview: true, name: 'Cathédrale Saint-Pierre', district: 'Vieille-Ville', category: 'Landmark lighting',
    x: 0.715, y: 0.295, focusZoom: 2.6, status: 'operational',
    illumination: {level: 1, glow: 0.45, radius: 0.08},
    devices: {total: 24, online: 24}, nominalKw: 16, powerKw: 16, todayKwh: 53,
    description: 'Façade and spire floodlighting.',
    lastEvent: 'All circuits healthy'
  },
  {
    id: 'GN-014', lat: 46.199631, lng: 6.144439, poolRadiusM: 70, mapZoom: 17.2, labelOverview: true, name: 'Uni Bastions', district: 'Plainpalais', category: 'Projection site',
    x: 0.930, y: 0.440, focusZoom: 2.5, status: 'standby',
    illumination: {level: 0.45, glow: 0.2, radius: 0.1},
    devices: {total: 14, online: 14}, nominalKw: 6, powerKw: 1.2, todayKwh: 5,
    description: 'Projection-mapping site, powered and waiting for the first show.',
    lastEvent: 'Projectors on standby'
  },
  {
    id: 'GN-015', lat: 46.199393, lng: 6.145301, poolRadiusM: 100, mapZoom: 16.8, labelOverview: false, name: 'Parc des Bastions', district: 'Plainpalais', category: 'Park illumination',
    x: 0.895, y: 0.520, focusZoom: 2.4, status: 'operational',
    illumination: {level: 1, glow: 0.4, radius: 0.11},
    devices: {total: 30, online: 30}, nominalKw: 13, powerKw: 13, todayKwh: 44,
    description: 'Lit trees and the Reformation wall surroundings.',
    lastEvent: 'All circuits healthy'
  }
];

/**
 * Christmas decorations (M2). Every decoration belongs to an installation id
 * and is driven by that installation's `illumination` (level and, optionally,
 * `festiveColour`). Ordinary street lighting is NOT affected by it.
 *
 * Lines follow the real street / bridge geometry already in the map tiles
 * (matched by OpenStreetMap name). Names must match the tiles exactly.
 */
export const FESTIVE_COLOUR = '#FFD078';

export const FESTIVE_LINES = [
  {installation: 'GN-002', kind: 'bridge', names: ['Pont du Mont-Blanc']},
  {installation: 'GN-003', kind: 'bridge', names: ['Pont des Bergues']},
  {installation: 'GN-004', kind: 'street', names: ['Quai du Mont-Blanc']},
  {installation: 'GN-006', kind: 'street', names: ['Rue du Rhône']},
  {installation: 'GN-008', kind: 'street', names: ['Rue du Marché', 'Rue du Marché (Rues-Basses)']},
  {installation: 'GN-009', kind: 'street', names: ['Rue de la Corraterie']},
  {installation: 'GN-010', kind: 'street', names: ['Grand-Rue']},
  {installation: 'GN-011', kind: 'street', names: ['Rue de la Cité']}
];

/** Illuminated Christmas trees (illustrative positions; `scale` exaggerates for legibility). */
export const FESTIVE_TREES = [
  {installation: 'GN-007', lat: 46.20336, lng: 6.14785, scale: 1.7},
  {installation: 'GN-012', lat: 46.20033, lng: 6.14921, scale: 1.5},
  {installation: 'GN-005', lat: 46.20426, lng: 6.15212, scale: 1.9},
  {installation: 'GN-015', lat: 46.19955, lng: 6.14545, scale: 1.7},
  {installation: 'GN-015', lat: 46.19924, lng: 6.14508, scale: 1.4}
];

/** Illustrative Christmas markets: a grid of small chalets. */
export const FESTIVE_MARKETS = [
  {installation: 'GN-005', lat: 46.20405, lng: 6.15275, angle: 18, rows: 2, cols: 4},
  {installation: 'GN-007', lat: 46.20318, lng: 6.14770, angle: 8, rows: 1, cols: 3}
];

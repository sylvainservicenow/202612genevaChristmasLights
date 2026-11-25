/**
 * Genève Noël 360 – night map style (P05).
 *
 * Styling only, over the OpenFreeMap (OpenMapTiles schema) vector tiles.
 * Layer groups, bottom to top:
 *   ground, lake (shore light, sparkle), parks
 *   ordinary roads + warm street lamps
 *   Christmas lines: bridges, quays, shopping streets, Old Town. They follow
 *     the real geometry and are driven per installation by the store.
 *   buildings (warm shopfront storeys, façade, roof cap)
 *   Christmas trees and chalets
 *   Jet d'Eau ground light (the water itself is a custom layer, geneva-jet.js)
 *   operational pins and labels (native symbol layers)
 *
 * Twinkle: animated values live in MapLibre *global state*
 * (`['global-state', key]`). One cheap `setGlobalStateProperty` per key per
 * tick re-evaluates every dependent layer, so no per-layer or per-light JS.
 */
import {MAP, FESTIVE_COLOUR} from '../constants/geneva-config.js';
import {festiveLevelExpr, festiveColourExpr, FESTIVE_KINDS, FESTIVE_KIND_NAMES} from './geneva-geo.js';

const MPP20 = (78271.517 * Math.cos((46.203 * Math.PI) / 180)) / 2 ** 20; // m/px at z20
const MPP10 = MPP20 * 1024;

/** Ground radius in metres (from an expression) -> pixels at every zoom. */
const metres = (expr) => [
  'interpolate', ['exponential', 2], ['zoom'],
  10, ['/', expr, MPP10],
  20, ['/', expr, MPP20]
];

export const PALETTE = {
  ground: '#171E28',
  water: '#0F3A55',
  waterShore: '#2B7491',
  park: '#233B32',
  wood: '#1D3329',
  road: '#45464A',
  roadMajor: '#55575C',
  path: '#3A3C40',
  lamp: '#C4A474',
  facade: '#303944',
  roof: '#505B68',
  christmas: FESTIVE_COLOUR,
  red: '#FF3B4E',
  green: '#4EE38A',
  ink: '#0B1119'
};

const nameKey = ['coalesce', ['get', 'name'], ''];
const inNames = (names) => ['in', nameKey, ['literal', names]];

/* ---------- Christmas line patterns ---------- */

const KIND_STYLE = {
  bridge: {strands: 2, off: [3, 10, 30], glow: [12, 26, 80], glowOp: 0.5, dotA: [0, 2.3], dotB: [0, 3.6], w: [3.2, 4.4, 8.4], accent: false, spark: [0, 8]},
  quay: {strands: 2, off: [2.5, 7, 22], glow: [10, 22, 64], glowOp: 0.46, dotA: [0, 2.6], dotB: [0, 4.1], w: [2.8, 3.8, 7.4], accent: true, spark: [0, 10]},
  shop: {strands: 2, off: [2, 5.5, 17], glow: [9, 19, 54], glowOp: 0.42, dotA: [0, 2.8], dotB: [0, 4.4], w: [2.6, 3.5, 6.8], accent: true, spark: [0, 11]},
  old: {strands: 1, off: [0, 0, 0], glow: [7, 14, 40], glowOp: 0.36, dotA: [0, 3], dotB: [0, 4.8], w: [2.4, 3.2, 6], accent: false, spark: [0, 12]}
};

const zoomStops = (v) => ['interpolate', ['linear'], ['zoom'], 14, v[0], 17, v[1], 19, v[2]];
const offsetExpr = (v, sign) => ['interpolate', ['linear'], ['zoom'], 14, sign * v[0], 17, sign * v[1], 19, sign * v[2]];
const gs = (key) => ['global-state', key];

/** Global-state keys animated by the map ticker. */
export const TWINKLE_KEYS = [
  ...FESTIVE_KINDS.flatMap((k) => [`${k}_a`, `${k}_b`, `${k}_acc`, `${k}_spark`]),
  'tree_0', 'tree_1', 'tree_2', 'breathe', 'water_a', 'water_b'
];

/** Festive line layer ids and the paint they need for the current state. */
export const festivePaint = (installations) => {
  const L = festiveLevelExpr(installations);
  const C = festiveColourExpr(installations);
  const paint = {};
  FESTIVE_KINDS.forEach((k) => {
    const s = KIND_STYLE[k];
    paint[`xmas-${k}-glow`] = {'line-color': C, 'line-opacity': ['*', s.glowOp, gs('breathe'), L]};
    for (let i = 0; i < s.strands; i++) {
      paint[`xmas-${k}-wire-${i}`] = {'line-color': C, 'line-opacity': ['*', 0.55, L]};
      paint[`xmas-${k}-a-${i}`] = {'line-color': C, 'line-opacity': ['*', gs(`${k}_a`), L]};
      paint[`xmas-${k}-b-${i}`] = {'line-color': '#FFF1CC', 'line-opacity': ['*', gs(`${k}_b`), L]};
    }
    paint[`xmas-${k}-spark`] = {'line-color': '#FFFFFF', 'line-opacity': ['*', gs(`${k}_spark`), L]};
    if (s.accent) {
      paint[`xmas-${k}-accr`] = {'line-color': PALETTE.red, 'line-opacity': ['*', gs(`${k}_acc`), L]};
      paint[`xmas-${k}-accg`] = {'line-color': PALETTE.green, 'line-opacity': ['*', gs(`${k}_acc`), L]};
    }
  });
  paint['xmas-reflect'] = {'line-color': C, 'line-opacity': ['*', 0.2, gs('breathe'), L]};
  return paint;
};

const xl = (id, kind, extra, installations, paintOverride = {}) => ({
  id, type: 'line', source: 'ofm', 'source-layer': 'transportation_name', minzoom: 13,
  filter: inNames(kind === 'reflect' ? [...FESTIVE_KIND_NAMES.bridge, ...FESTIVE_KIND_NAMES.quay] : FESTIVE_KIND_NAMES[kind]),
  layout: {'line-cap': 'round', 'line-join': 'round'},
  paint: {...extra, ...paintOverride, ...(festivePaint(installations)[id] || {})}
});

const kindLayers = (k, installations) => {
  const s = KIND_STYLE[k];
  const layers = [
    xl(`xmas-${k}-glow`, k, {'line-width': zoomStops(s.glow), 'line-blur': zoomStops([s.glow[0] * 0.6, s.glow[1] * 0.7, s.glow[2] * 0.5])}, installations)
  ];
  for (let i = 0; i < s.strands; i++) {
    const sign = s.strands === 1 ? 0 : i === 0 ? 1 : -1;
    const off = s.strands === 1 ? {} : {'line-offset': offsetExpr(s.off, sign)};
    layers.push(xl(`xmas-${k}-wire-${i}`, k, {'line-width': zoomStops([0.5, 1, 2.2]), ...off}, installations));
    layers.push(xl(`xmas-${k}-a-${i}`, k, {'line-width': zoomStops(s.w), 'line-dasharray': [s.dotA[0], s.dotA[1] + i * 0.35], ...off}, installations));
    layers.push(xl(`xmas-${k}-b-${i}`, k, {'line-width': zoomStops(s.w.map((v) => v * 0.72)), 'line-dasharray': [s.dotB[0], s.dotB[1] + i * 0.5], ...off}, installations));
  }
  layers.push(xl(`xmas-${k}-spark`, k, {'line-width': zoomStops(s.w.map((v) => v * 1.7)), 'line-dasharray': s.spark, 'line-blur': 0.8}, installations));
  if (s.accent) {
    layers.push(xl(`xmas-${k}-accr`, k, {'line-width': zoomStops(s.w.map((v) => v * 0.95)), 'line-dasharray': [0, 7.3]}, installations));
    layers.push(xl(`xmas-${k}-accg`, k, {'line-width': zoomStops(s.w.map((v) => v * 0.95)), 'line-dasharray': [0, 9.1]}, installations));
  }
  return layers;
};

export const buildStyle = (installations) => ({
  version: 8,
  name: MAP.styleName,
  glyphs: MAP.glyphs,
  state: Object.fromEntries(TWINKLE_KEYS.map((k) => [k, {default: 1}])),
  sources: {
    ofm: {type: 'vector', url: MAP.vectorTiles},
    inst: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    sel: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    jet: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    xmas: {type: 'geojson', data: {type: 'FeatureCollection', features: []}}
  },
  // Warm city haze on the horizon instead of dead black.
  sky: {
    'sky-color': '#0B1424',
    'horizon-color': '#6A5444',
    'fog-color': '#2A2230',
    'sky-horizon-blend': 0.55,
    'horizon-fog-blend': 0.75,
    'fog-ground-blend': 0.3
  },
  // A fixed, cool moonlight from the south-west gives façades real contrast.
  light: {anchor: 'map', position: [1.6, 225, 38], color: '#DCE5F5', intensity: 0.6},
  layers: [
    {id: 'background', type: 'background', paint: {'background-color': PALETTE.ground}},
    {
      id: 'landcover', type: 'fill', source: 'ofm', 'source-layer': 'landcover',
      paint: {'fill-color': ['match', ['get', 'class'], 'wood', PALETTE.wood, 'grass', PALETTE.park, PALETTE.ground], 'fill-opacity': 0.95}
    },
    {
      id: 'landuse', type: 'fill', source: 'ofm', 'source-layer': 'landuse',
      paint: {
        'fill-color': ['match', ['get', 'class'],
          'cemetery', PALETTE.wood, 'pitch', PALETTE.wood, 'playground', PALETTE.park,
          'commercial', '#1F2430', 'industrial', '#161C25', 'residential', '#1B222C', '#1B222C'],
        'fill-opacity': 0.9
      }
    },
    {id: 'park', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: {'fill-color': PALETTE.park, 'fill-opacity': 0.98}},

    // The lake: deep blue-teal with a lighter shallow band and moving sparkle.
    {id: 'water', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: {'fill-color': PALETTE.water}},
    {
      id: 'water-shore', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 12.5,
      paint: {
        'line-color': PALETTE.waterShore,
        'line-opacity': 0.5,
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 4, 16, 18, 19, 60],
        'line-blur': ['interpolate', ['linear'], ['zoom'], 13, 4, 19, 30]
      }
    },
    {
      id: 'water-warm', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 13,
      paint: {'line-color': PALETTE.lamp, 'line-opacity': 0.14, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 18, 10], 'line-blur': 5}
    },
    {
      id: 'water-sparkle-a', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 14,
      layout: {'line-cap': 'round'},
      paint: {
        'line-color': '#BFD9FF', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.6, 19, 4],
        'line-dasharray': [0, 5], 'line-offset': ['interpolate', ['linear'], ['zoom'], 14, 5, 19, 26],
        'line-opacity': ['*', 0.5, gs('water_a')]
      }
    },
    {
      id: 'water-sparkle-b', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 14,
      layout: {'line-cap': 'round'},
      paint: {
        'line-color': '#FFE6B8', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.4, 19, 3.6],
        'line-dasharray': [0, 7.3], 'line-offset': ['interpolate', ['linear'], ['zoom'], 14, 9, 19, 44],
        'line-opacity': ['*', 0.45, gs('water_b')]
      }
    },
    {
      id: 'waterway', type: 'line', source: 'ofm', 'source-layer': 'waterway',
      paint: {'line-color': PALETTE.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 6]}
    },

    // Ordinary roads: dark and quiet.
    {
      id: 'road-minor', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['all',
        ['match', ['get', 'class'], ['minor', 'service', 'pedestrian', 'path', 'track'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'brunnel'], 'bridge']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {
        'line-color': ['match', ['get', 'class'], ['path', 'track'], PALETTE.path, PALETTE.road],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.5, 17, 0.95],
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 16, 1.5, 19, 7]
      }
    },
    {
      id: 'road-major', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 12,
      filter: ['all',
        ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'brunnel'], 'bridge']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': PALETTE.roadMajor, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 16, 3, 19, 14]}
    },
    {
      id: 'bridge-casing', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'brunnel'], 'bridge'],
      paint: {'line-color': PALETTE.ink, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 7, 19, 26]}
    },
    {
      id: 'bridge-core', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'brunnel'], 'bridge'],
      paint: {'line-color': '#5D6066', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 16, 4, 19, 17]}
    },
    // Ordinary street lamps: warm, small, steady (clearly different from Christmas lights).
    {
      id: 'street-lamps', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 14.5,
      filter: ['all',
        ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'minor', 'pedestrian'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: {'line-cap': 'round'},
      paint: {
        'line-color': PALETTE.lamp,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0.3, 18, 0.8],
        'line-width': ['interpolate', ['linear'], ['zoom'], 14.5, 1.4, 19, 3.4],
        'line-dasharray': [0, 6.5],
        'line-blur': 0.6
      }
    },
    {
      id: 'building-glow', type: 'line', source: 'ofm', 'source-layer': 'building', minzoom: 14.5,
      paint: {
        'line-color': '#D9A560',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0.1, 18, 0.34],
        'line-width': ['interpolate', ['linear'], ['zoom'], 14.5, 0.5, 18, 1.8],
        'line-blur': 1
      }
    },

    // Ground pools of Christmas light (state driven).
    {
      id: 'inst-pool', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'poolR']),
        'circle-color': PALETTE.christmas,
        'circle-blur': 1,
        'circle-opacity': ['*', ['get', 'level'], ['get', 'glow'], 0.34, gs('breathe')]
      }
    },
    {
      id: 'xmas-pool', type: 'circle', source: 'xmas', filter: ['==', ['get', 'kind'], 'pool'],
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']),
        'circle-color': PALETTE.christmas,
        'circle-blur': 0.9,
        'circle-opacity': ['*', ['get', 'level'], ['get', 'o'], gs('breathe')]
      }
    },

    // Christmas lines (bridges, quays, shopping streets, Old Town) and their reflection on the lake.
    xl('xmas-reflect', 'reflect', {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 30, 17, 90, 19, 220],
      'line-blur': ['interpolate', ['linear'], ['zoom'], 14, 20, 19, 110]
    }, installations),
    ...FESTIVE_KINDS.flatMap((k) => kindLayers(k, installations)),

    // Buildings: warm lit shopfronts, slate façade, lighter roof cap.
    {
      id: 'buildings', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 13,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8],
          0, '#38383A', 12, '#363B41', 25, PALETTE.facade, 60, '#3A4654', 100, '#425060'],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': true
      }
    },
    {
      id: 'building-shopfronts', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 15,
      filter: ['all', ['!=', ['get', 'hide_3d'], true], ['==', ['coalesce', ['get', 'render_min_height'], 0], 0]],
      paint: {
        'fill-extrusion-color': '#8A6340',
        'fill-extrusion-height': ['min', ['coalesce', ['get', 'render_height'], 8], 6],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.34,
        'fill-extrusion-vertical-gradient': false
      }
    },
    {
      id: 'building-roofs', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 14,
      filter: ['all', ['!=', ['get', 'hide_3d'], true], ['>', ['coalesce', ['get', 'render_height'], 8], 6]],
      paint: {
        'fill-extrusion-color': PALETTE.roof,
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['max', ['-', ['coalesce', ['get', 'render_height'], 8], 1.4], ['coalesce', ['get', 'render_min_height'], 0]],
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': false
      }
    },

    // Trees and chalets: small store-driven extrusions with gently twinkling lights.
    {
      id: 'xmas-objects', type: 'fill-extrusion', source: 'xmas', filter: ['!=', ['get', 'kind'], 'pool'],
      paint: {
        'fill-extrusion-color': ['match', ['get', 'kind'],
          'body', ['interpolate', ['linear'], ['get', 'level'], 0, '#1B3328', 1, '#3F7A4A'],
          'band', ['interpolate', ['linear'], ['*', ['get', 'level'],
            ['case', ['==', ['get', 'grp'], 0], gs('tree_0'), ['==', ['get', 'grp'], 1], gs('tree_1'), gs('tree_2')]],
          0, '#3A3F45', 1, PALETTE.christmas],
          'star', ['interpolate', ['linear'], ['*', ['get', 'level'],
            ['case', ['==', ['get', 'grp'], 0], gs('tree_1'), ['==', ['get', 'grp'], 1], gs('tree_2'), gs('tree_0')]],
          0, '#4A4E54', 1, '#FFF0C0'],
          'wall', ['interpolate', ['linear'], ['get', 'level'], 0, '#3A3330', 1, '#B0703C'],
          'roof', '#D8D3C8',
          '#888888'],
        'fill-extrusion-height': ['get', 'h'],
        'fill-extrusion-base': ['get', 'b'],
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': true
      }
    },

    // Pin footprints on the ground, attached to the real coordinates.
    {
      id: 'foot-halo', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 7, 15, 12, 17, 30, 19, 96],
        'circle-color': ['get', 'colour'],
        'circle-blur': 0.9,
        'circle-opacity': 0.22
      }
    },
    {
      id: 'foot-core', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 2.2, 15, 3.8, 17, 9.5, 19, 30],
        'circle-color': ['get', 'colour'],
        'circle-opacity': 0.85,
        'circle-stroke-color': '#FFF3D6',
        'circle-stroke-width': 1,
        'circle-stroke-opacity': 0.6
      }
    },
    {
      id: 'alert-ping', type: 'circle', source: 'inst', filter: ['get', 'alert'],
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 10, 19, 120],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': ['get', 'colour'],
        'circle-stroke-width': 1.5,
        'circle-stroke-opacity': 0.6
      }
    },
    {
      id: 'sel-fill', type: 'circle', source: 'sel',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']),
        'circle-color': ['get', 'colour'],
        'circle-blur': 0.6,
        'circle-opacity': 0.2
      }
    },
    {
      id: 'sel-ring', type: 'circle', source: 'sel',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']),
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': '#FFD58A',
        'circle-stroke-width': 2,
        'circle-stroke-opacity': 0.8
      }
    },

    // Jet d'Eau: coloured light on the lake (the water is the custom layer "jet-particles").
    {
      id: 'jet-glow', type: 'circle', source: 'jet', filter: ['in', ['get', 'kind'], ['literal', ['base', 'core']]],
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']),
        'circle-color': ['get', 'c'],
        'circle-blur': 1,
        'circle-opacity': ['get', 'o']
      }
    },
    {
      // Fallback only: shown if the WebGL particle layer fails to start.
      id: 'jet-plume', type: 'fill-extrusion', source: 'jet', filter: ['==', ['get', 'kind'], 'plume'],
      layout: {visibility: 'none'},
      paint: {
        'fill-extrusion-color': ['get', 'c'],
        'fill-extrusion-height': ['get', 'h'],
        'fill-extrusion-base': ['get', 'b'],
        'fill-extrusion-opacity': 0.55,
        'fill-extrusion-vertical-gradient': false
      }
    },

    // Operational labels and pins (kept smaller than the decorations they serve).
    labelLayer('lbl-other', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']], ['!', ['get', 'landmark']]], 15.9),
    labelLayer('lbl-landmark', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']], ['get', 'landmark']], 14.6),
    pinLayer('pins', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']]], 0.8),
    pinLayer('pins-alert', ['all', ['!', ['get', 'sel']], ['get', 'alert']], 0.9),
    pinLayer('pins-sel', ['get', 'sel'], 1.05),
    labelLayer('lbl-alert', ['all', ['!', ['get', 'sel']], ['get', 'alert']], 14.2),
    labelLayer('lbl-sel', ['get', 'sel'], 0, true)
  ]
});

function pinLayer(id, filter, size) {
  return {
    id, type: 'symbol', source: 'inst', filter,
    layout: {
      'icon-image': ['concat', 'pin-', ['get', 'status']],
      'icon-anchor': 'bottom',
      'icon-size': size,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport',
      'symbol-z-order': 'viewport-y'
    }
  };
}

function labelLayer(id, filter, minzoom, selected = false) {
  return {
    id, type: 'symbol', source: 'inst', filter, minzoom,
    layout: {
      'text-field': ['format',
        ['get', 'name'], {'font-scale': 1},
        '\n', {},
        ['upcase', ['get', 'statusLabel']], {'font-scale': 0.68, 'text-color': ['get', 'colour']}],
      'text-font': ['Noto Sans Regular'],
      'text-size': selected ? 12.5 : 11,
      'text-anchor': 'left',
      'text-justify': 'left',
      'text-offset': selected ? [2.0, -3.6] : [1.9, -3.3],
      'text-max-width': 14,
      'text-line-height': 1.25,
      'text-letter-spacing': 0.01,
      'text-allow-overlap': false,
      'text-pitch-alignment': 'viewport',
      'text-rotation-alignment': 'viewport'
    },
    paint: {
      'text-color': '#FFF3E0',
      'text-halo-color': PALETTE.ink,
      'text-halo-width': 2.2,
      'text-halo-blur': 0.6
    }
  };
}

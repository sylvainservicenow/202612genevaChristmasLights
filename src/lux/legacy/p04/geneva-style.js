/**
 * Genève Noël 360 – night map style (M2).
 *
 * Styling only, over the OpenFreeMap (OpenMapTiles schema) vector tiles.
 * Layer groups, bottom to top:
 *   ground, water, parks            neutral charcoal / slate palette
 *   ordinary roads + street lamps   dark, restrained
 *   Christmas decorations (lines)   follow real street / bridge geometry,
 *                                   driven per installation by the store
 *   buildings (façade + roof cap)
 *   Christmas trees and chalets     small extrusions, same store-driven state
 *   operational pins and labels     native symbol layers (collision-aware)
 */
import {MAP, FESTIVE_COLOUR} from '../constants/geneva-config.js';
import {
  festiveLevelExpr, festiveColourExpr, FESTIVE_NAMES, FESTIVE_BRIDGE_NAMES, FESTIVE_STREET_NAMES
} from './geneva-geo.js';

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
  water: '#102B40',
  park: '#233B32',
  wood: '#1D3329',
  road: '#45464A',
  roadMajor: '#55575C',
  path: '#3A3C40',
  lamp: '#B49A6C',
  facade: '#303944',
  roof: '#505B68',
  christmas: FESTIVE_COLOUR,
  ink: '#0B1119'
};

const nameKey = ['coalesce', ['get', 'name'], ''];
const inNames = (names) => ['in', nameKey, ['literal', names]];

/**
 * Paint properties of the Christmas line layers. Rebuilt whenever the state
 * changes (and by the twinkle ticker with `tw` in 0.6..1).
 */
export const festivePaint = (installations, tw = 1) => {
  const L = festiveLevelExpr(installations);
  const C = festiveColourExpr(installations);
  const tb = Math.min(1, Math.max(0.6, 1.6 - tw));
  return {
    'xmas-glow': {'line-color': C, 'line-opacity': ['*', 0.3, L]},
    'xmas-wire-street': {'line-color': C, 'line-opacity': ['*', 0.5, L]},
    'xmas-wire-bridge-l': {'line-color': C, 'line-opacity': ['*', 0.55, L]},
    'xmas-wire-bridge-r': {'line-color': C, 'line-opacity': ['*', 0.55, L]},
    'xmas-bulbs-a': {'line-color': C, 'line-opacity': ['*', tw, L]},
    'xmas-bulbs-b': {'line-color': '#FFF1CC', 'line-opacity': ['*', tb * 0.9, L]},
    'xmas-bridge-bulbs-l': {'line-color': C, 'line-opacity': ['*', tw, L]},
    'xmas-bridge-bulbs-r': {'line-color': '#FFF1CC', 'line-opacity': ['*', tb, L]}
  };
};

const lineLayer = (id, filter, paint, extra, installations) => ({
  id, type: 'line', source: 'ofm', 'source-layer': 'transportation_name', minzoom: 13, filter,
  layout: {'line-cap': 'round', 'line-join': 'round'},
  paint: {...paint, ...extra, ...festivePaint(installations)[id]}
});

const offsetPx = (sign) => ['interpolate', ['linear'], ['zoom'], 14, sign * 2.5, 17, sign * 9, 19, sign * 28];

export const buildStyle = (installations) => ({
  version: 8,
  name: MAP.styleName,
  glyphs: MAP.glyphs,
  sources: {
    ofm: {type: 'vector', url: MAP.vectorTiles},
    dem: {
      type: 'raster-dem',
      tiles: [MAP.terrainTiles],
      tileSize: 512,
      encoding: 'terrarium',
      maxzoom: 12,
      attribution: '<a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>'
    },
    inst: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    sel: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    jet: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    xmas: {type: 'geojson', data: {type: 'FeatureCollection', features: []}}
  },
  terrain: {source: 'dem', exaggeration: MAP.terrainExaggeration},
  sky: {
    'sky-color': '#0A1220',
    'horizon-color': '#33445F',
    'fog-color': '#121B2A',
    'sky-horizon-blend': 0.5,
    'horizon-fog-blend': 0.8,
    'fog-ground-blend': 0.5
  },
  // A fixed, cool moonlight from the south-west gives façades real contrast.
  light: {anchor: 'map', position: [1.6, 225, 38], color: '#DCE5F5', intensity: 0.6},
  layers: [
    {id: 'background', type: 'background', paint: {'background-color': PALETTE.ground}},
    {
      id: 'hillshade', type: 'hillshade', source: 'dem',
      paint: {
        'hillshade-shadow-color': '#05080D',
        'hillshade-highlight-color': '#2B394D',
        'hillshade-accent-color': '#0C121B',
        'hillshade-exaggeration': 0.55
      }
    },
    {
      id: 'landcover', type: 'fill', source: 'ofm', 'source-layer': 'landcover',
      paint: {'fill-color': ['match', ['get', 'class'], 'wood', PALETTE.wood, 'grass', PALETTE.park, PALETTE.ground], 'fill-opacity': 0.95}
    },
    {
      id: 'landuse', type: 'fill', source: 'ofm', 'source-layer': 'landuse',
      paint: {
        'fill-color': ['match', ['get', 'class'],
          'cemetery', PALETTE.wood, 'pitch', PALETTE.wood, 'playground', PALETTE.park,
          'commercial', '#1C2430', 'industrial', '#161C25', 'residential', '#1A212B', '#1A212B'],
        'fill-opacity': 0.9
      }
    },
    {id: 'park', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: {'fill-color': PALETTE.park, 'fill-opacity': 0.98}},

    {id: 'water', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: {'fill-color': PALETTE.water}},
    {
      id: 'water-edge-glow', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 13,
      paint: {'line-color': PALETTE.lamp, 'line-opacity': 0.1, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 18, 7], 'line-blur': 4}
    },
    {
      id: 'waterway', type: 'line', source: 'ofm', 'source-layer': 'waterway',
      paint: {'line-color': PALETTE.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 6]}
    },

    // Ordinary roads: dark and quiet. Street lamps are small warm dots.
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
      paint: {
        'line-color': PALETTE.roadMajor,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 16, 3, 19, 14]
      }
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
    {
      id: 'street-lamps', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 15.5,
      filter: ['all',
        ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'minor', 'pedestrian'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: {'line-cap': 'round'},
      paint: {
        'line-color': PALETTE.lamp,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 15.5, 0.25, 18, 0.7],
        'line-width': ['interpolate', ['linear'], ['zoom'], 15.5, 1.4, 19, 3.2],
        'line-dasharray': [0, 7],
        'line-blur': 0.6
      }
    },
    {
      id: 'building-glow', type: 'line', source: 'ofm', 'source-layer': 'building', minzoom: 15,
      paint: {
        'line-color': PALETTE.lamp,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0.05, 18, 0.28],
        'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.5, 18, 1.6],
        'line-blur': 1
      }
    },

    // Warm ground pools: Christmas presence per installation (state driven).
    {
      id: 'inst-pool', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'poolR']),
        'circle-color': PALETTE.christmas,
        'circle-blur': 1,
        'circle-opacity': ['*', ['get', 'level'], ['get', 'glow'], 0.3]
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
        'circle-opacity': ['*', ['get', 'level'], ['get', 'o']]
      }
    },

    // Christmas lines: bridges (two strands) and streets (one overhead strand).
    lineLayer('xmas-glow', inNames(FESTIVE_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 7, 16, 16, 19, 48],
      'line-blur': ['interpolate', ['linear'], ['zoom'], 14, 5, 19, 22]
    }, installations),
    lineLayer('xmas-wire-street', inNames(FESTIVE_STREET_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.5, 17, 1, 19, 2.2]
    }, installations),
    lineLayer('xmas-wire-bridge-l', inNames(FESTIVE_BRIDGE_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.5, 17, 1, 19, 2.2], 'line-offset': offsetPx(1)
    }, installations),
    lineLayer('xmas-wire-bridge-r', inNames(FESTIVE_BRIDGE_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.5, 17, 1, 19, 2.2], 'line-offset': offsetPx(-1)
    }, installations),
    lineLayer('xmas-bulbs-a', inNames(FESTIVE_STREET_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2.2, 17, 3.2, 19, 6],
      'line-dasharray': [0, 3.1]
    }, installations),
    lineLayer('xmas-bulbs-b', inNames(FESTIVE_STREET_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.6, 17, 2.4, 19, 4.6],
      'line-dasharray': [0, 4.7]
    }, installations),
    lineLayer('xmas-bridge-bulbs-l', inNames(FESTIVE_BRIDGE_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2.4, 17, 3.4, 19, 6.4],
      'line-dasharray': [0, 2.8], 'line-offset': offsetPx(1)
    }, installations),
    lineLayer('xmas-bridge-bulbs-r', inNames(FESTIVE_BRIDGE_NAMES), {}, {
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2.4, 17, 3.4, 19, 6.4],
      'line-dasharray': [0, 3.6], 'line-offset': offsetPx(-1)
    }, installations),

    // Buildings: slate façade, lighter roof cap, natural tone variation by height.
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

    // Trees, chalets: small store-driven extrusions.
    {
      id: 'xmas-objects', type: 'fill-extrusion', source: 'xmas', filter: ['!=', ['get', 'kind'], 'pool'],
      paint: {
        'fill-extrusion-color': ['match', ['get', 'kind'],
          'body', ['interpolate', ['linear'], ['get', 'level'], 0, '#1B3328', 1, '#3F7A4A'],
          'band', ['interpolate', ['linear'], ['get', 'level'], 0, '#3A3F45', 1, PALETTE.christmas],
          'star', ['interpolate', ['linear'], ['get', 'level'], 0, '#4A4E54', 1, '#FFF0C0'],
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
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 8, 15, 14, 17, 34, 19, 108],
        'circle-color': ['get', 'colour'],
        'circle-blur': 0.9,
        'circle-opacity': 0.3
      }
    },
    {
      id: 'foot-core', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 2.6, 15, 4.4, 17, 11, 19, 34],
        'circle-color': ['get', 'colour'],
        'circle-opacity': 0.9,
        'circle-stroke-color': '#FFF3D6',
        'circle-stroke-width': 1,
        'circle-stroke-opacity': 0.7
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

    // Selection ring on the ground.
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

    // Jet d'Eau: colour and brightness from state.
    {
      id: 'jet-glow', type: 'circle', source: 'jet', filter: ['==', ['get', 'kind'], 'base'],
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
      id: 'jet-plume', type: 'fill-extrusion', source: 'jet', filter: ['==', ['get', 'kind'], 'plume'],
      paint: {
        'fill-extrusion-color': ['get', 'c'],
        'fill-extrusion-height': ['get', 'h'],
        'fill-extrusion-base': ['get', 'b'],
        'fill-extrusion-opacity': 0.6,
        'fill-extrusion-vertical-gradient': false
      }
    },

    // Operational labels, bottom (lowest priority) to top. Native collision
    // keeps them from overlapping; higher layers are placed first.
    ...labelLayers(),

    // Operational pins (icons are generated at runtime, see geneva-map.js).
    pinLayer('pins', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']]], 1),
    pinLayer('pins-alert', ['all', ['!', ['get', 'sel']], ['get', 'alert']], 1.1),
    pinLayer('pins-sel', ['get', 'sel'], 1.28),

    labelLayer('lbl-alert', ['all', ['!', ['get', 'sel']], ['get', 'alert']], 13.5),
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
      'text-size': selected ? 13.5 : 12,
      'text-anchor': 'left',
      'text-justify': 'left',
      'text-offset': selected ? [2.3, -4.1] : [1.95, -3.5],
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

function labelLayers() {
  return [
    labelLayer('lbl-other', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']], ['!', ['get', 'landmark']]], 15.7),
    labelLayer('lbl-landmark', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']], ['get', 'landmark']], 14.3)
  ];
}

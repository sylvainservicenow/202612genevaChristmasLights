/**
 * Genève Noël 360 – night map style.
 *
 * Pure style definition over the OpenFreeMap (OpenMapTiles schema) vector
 * tiles. No geometry is created here: buildings, streets, bridges, parks and
 * water are all imported from OpenStreetMap data. Only the styling and the
 * operational overlays (driven by the state store) are ours.
 */
import {MAP} from '../constants/geneva-config.js';

const MPP20 = (78271.517 * Math.cos((46.203 * Math.PI) / 180)) / 2 ** 20; // m/px at z20
const MPP10 = MPP20 * 1024;

/** Ground radius in metres (from a feature property) -> pixels at every zoom. */
const metres = (expr) => [
  'interpolate', ['exponential', 2], ['zoom'],
  10, ['/', expr, MPP10],
  20, ['/', expr, MPP20]
];

const PALETTE = {
  void: '#050a1c',
  land: '#0a1230',
  park: '#0c2231',
  wood: '#0a1d29',
  water: '#06143a',
  waterEdge: '#ffb866',
  roadGlow: '#ff9a3c',
  roadMajor: '#ffcf80',
  roadMinor: '#e3a459',
  roadPath: '#9f8156',
  bridge: '#ffdca5',
  label: '#d9b673'
};

export const buildStyle = () => ({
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
    jet: {type: 'geojson', data: {type: 'FeatureCollection', features: []}}
  },
  terrain: {source: 'dem', exaggeration: MAP.terrainExaggeration},
  sky: {
    'sky-color': '#07123a',
    'horizon-color': '#35508c',
    'fog-color': '#101d4a',
    'sky-horizon-blend': 0.55,
    'horizon-fog-blend': 0.85,
    'fog-ground-blend': 0.5
  },
  light: {anchor: 'viewport', position: [1.3, 205, 38], color: '#9db6ff', intensity: 0.34},
  layers: [
    {id: 'background', type: 'background', paint: {'background-color': PALETTE.void}},

    {
      id: 'hillshade', type: 'hillshade', source: 'dem',
      paint: {
        'hillshade-shadow-color': '#02050f',
        'hillshade-highlight-color': '#1d3570',
        'hillshade-accent-color': '#080f26',
        'hillshade-exaggeration': 0.5
      }
    },
    {
      id: 'landcover', type: 'fill', source: 'ofm', 'source-layer': 'landcover',
      paint: {'fill-color': ['match', ['get', 'class'], 'wood', PALETTE.wood, 'grass', PALETTE.park, PALETTE.land], 'fill-opacity': 0.9}
    },
    {
      id: 'landuse', type: 'fill', source: 'ofm', 'source-layer': 'landuse',
      paint: {
        'fill-color': ['match', ['get', 'class'],
          'cemetery', PALETTE.wood, 'pitch', PALETTE.wood, 'playground', PALETTE.park, PALETTE.land],
        'fill-opacity': 0.85
      }
    },
    {id: 'park', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: {'fill-color': PALETTE.park, 'fill-opacity': 0.95}},

    // Warm pools of festive light on the ground, one per installation (state-driven).
    {
      id: 'inst-pool', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'poolR']),
        'circle-color': '#ffb862',
        'circle-blur': 1,
        'circle-opacity': ['*', ['get', 'level'], ['get', 'glow'], 0.42]
      }
    },

    {id: 'water', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: {'fill-color': PALETTE.water}},
    {
      id: 'water-edge-glow', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 13,
      paint: {
        'line-color': PALETTE.waterEdge,
        'line-opacity': 0.22,
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 18, 8],
        'line-blur': 4
      }
    },
    {
      id: 'waterway', type: 'line', source: 'ofm', 'source-layer': 'waterway',
      paint: {'line-color': '#0b2152', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 6]}
    },

    // Streets: soft warm glow beneath a thin lit core.
    {
      id: 'road-glow', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 12.5,
      filter: ['all',
        ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'pedestrian'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {
        'line-color': PALETTE.roadGlow,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.1, 17, 0.26],
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 8, 19, 28],
        'line-blur': ['interpolate', ['linear'], ['zoom'], 13, 2, 19, 14]
      }
    },
    {
      id: 'road-minor', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['all',
        ['match', ['get', 'class'], ['minor', 'service', 'pedestrian', 'path', 'track'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'brunnel'], 'bridge']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {
        'line-color': ['match', ['get', 'class'], ['path', 'track'], PALETTE.roadPath, PALETTE.roadMinor],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 17, 0.85],
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 16, 1.3, 19, 6]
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
        'line-opacity': 0.9,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 16, 2.6, 19, 12]
      }
    },
    // Bridges stand out: dark casing, bright core.
    {
      id: 'bridge-casing', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'brunnel'], 'bridge'],
      paint: {'line-color': PALETTE.void, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 7, 19, 26]}
    },
    {
      id: 'bridge-core', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'brunnel'], 'bridge'],
      paint: {'line-color': PALETTE.bridge, 'line-opacity': 0.95, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 16, 4, 19, 17]}
    },

    // Façade glow at street level, from the real footprints.
    {
      id: 'building-glow', type: 'line', source: 'ofm', 'source-layer': 'building', minzoom: 14.5,
      paint: {
        'line-color': '#ffb45e',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 14.5, 0.1, 17, 0.4],
        'line-width': ['interpolate', ['linear'], ['zoom'], 14.5, 0.5, 18, 2],
        'line-blur': 1
      }
    },
    {
      id: 'buildings', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 13,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8],
          0, '#17234a', 15, '#1f2f5c', 40, '#2e4378', 90, '#4a64a3'],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.96,
        'fill-extrusion-vertical-gradient': true
      }
    },

    // Dimming overlay: independent of status, driven by illumination level.
    {
      id: 'inst-dim', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['*', ['get', 'poolR'], 0.9]),
        'circle-color': '#03061a',
        'circle-blur': 0.9,
        'circle-opacity': ['*', ['-', 1, ['get', 'level']], 0.62]
      }
    },

    // Pin footprints: a lit ellipse on the ground under every marker.
    {
      id: 'foot-halo', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 9, 15, 15, 17, 38, 19, 120],
        'circle-color': ['get', 'colour'],
        'circle-blur': 0.9,
        'circle-opacity': 0.35
      }
    },
    {
      id: 'foot-core', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 3, 15, 5, 17, 12, 19, 38],
        'circle-color': ['get', 'colour'],
        'circle-opacity': 0.9,
        'circle-stroke-color': '#fff3d6',
        'circle-stroke-width': 1,
        'circle-stroke-opacity': 0.7
      }
    },

    // Selection: a lit ring on the ground.
    {
      id: 'sel-fill', type: 'circle', source: 'sel',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']),
        'circle-color': ['get', 'colour'],
        'circle-blur': 0.6,
        'circle-opacity': 0.22
      }
    },
    {
      id: 'sel-ring', type: 'circle', source: 'sel',
      paint: {
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']),
        'circle-color': 'rgba(0,0,0,0)',
        'circle-opacity': 1,
        'circle-stroke-color': '#ffd58a',
        'circle-stroke-width': 2,
        'circle-stroke-opacity': 0.8
      }
    },

    // Jet d'Eau: three tapering extrusions, colour and brightness from state.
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
        'fill-extrusion-opacity': 0.55,
        'fill-extrusion-vertical-gradient': false
      }
    },

    // Labels (kept restrained: the pins carry the names).
    {
      id: 'label-water', type: 'symbol', source: 'ofm', 'source-layer': 'water_name', minzoom: 11,
      layout: {
        'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 14,
        'text-letter-spacing': 0.4,
        'text-transform': 'uppercase'
      },
      paint: {'text-color': '#5f7fc4', 'text-opacity': 0.7, 'text-halo-color': PALETTE.water, 'text-halo-width': 1}
    },
    {
      id: 'label-street', type: 'symbol', source: 'ofm', 'source-layer': 'transportation_name', minzoom: 15.6,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 15.6, 9, 18, 13],
        'text-pitch-alignment': 'map',
        'text-rotation-alignment': 'map'
      },
      paint: {'text-color': PALETTE.label, 'text-opacity': 0.8, 'text-halo-color': PALETTE.void, 'text-halo-width': 1.4}
    }
  ]
});

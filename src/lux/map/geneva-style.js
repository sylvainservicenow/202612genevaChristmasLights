/**
 * Genève Noël 360 – night map style (P06).
 *
 * Styling only, over the OpenFreeMap (OpenMapTiles schema) vector tiles.
 * Three distinct kinds of light, bottom to top:
 *   1. AMBIENT city lighting: warm road haze, street lamps, façade glow and lit
 *      windows. Steady, independent of every installation and of energy figures.
 *   2. CHRISTMAS lighting: bridges, quays, shopping streets, Old Town, trees,
 *      chalets and sparkle points. Driven per installation by the store.
 *   3. OPERATIONAL status: pins and labels (native symbol layers).
 *
 * RENDERING RELIABILITY RULE
 * In MapLibre, updating a *data-driven* paint property (one that depends on
 * feature properties) marks the whole vector source for reload and pauses its
 * tiles. Therefore:
 *   - per-installation levels live in the ALPHA of data-driven colours, which
 *     are only rewritten when the state really changes;
 *   - every animated value (twinkle, breathing) is a plain constant opacity on
 *     its own layer; `ANIMATED` lists them and `animatedValues(t)` drives them.
 * Never put an animated value inside a data-driven expression.
 */
import {MAP, FESTIVE_COLOUR} from '../constants/geneva-config.js';
import {festiveColourExpr, FESTIVE_KINDS, FESTIVE_KIND_NAMES} from './geneva-geo.js';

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
  road: '#4A4A4D',
  roadMajor: '#5A5A5D',
  path: '#3E3F43',
  lamp: '#F0C27A',
  haze: '#E9A25C',
  facade: '#303944',
  roof: '#505B68',
  christmas: FESTIVE_COLOUR,
  red: '#FF3B4E',
  green: '#4EE38A',
  ink: '#0B1119'
};

const nameKey = ['coalesce', ['get', 'name'], ''];
const inNames = (names) => ['in', nameKey, ['literal', names]];
const zoomStops = (v) => ['interpolate', ['linear'], ['zoom'], 14, v[0], 17, v[1], 19, v[2]];
const offsetExpr = (v, sign) => ['interpolate', ['linear'], ['zoom'], 14, sign * v[0], 17, sign * v[1], 19, sign * v[2]];

/* ---------- Christmas line patterns ---------- */

const KIND_STYLE = {
  bridge: {strands: 2, off: [3, 10, 30], glow: [14, 30, 90], glowOp: 0.6, dotA: [0, 2.2], dotB: [0, 3.5], w: [3.8, 5.2, 9.6], accent: false, spark: [0, 8]},
  quay: {strands: 2, off: [2.5, 7, 22], glow: [12, 26, 72], glowOp: 0.55, dotA: [0, 2.5], dotB: [0, 4], w: [3.4, 4.6, 8.4], accent: true, spark: [0, 10]},
  shop: {strands: 2, off: [2, 5.5, 17], glow: [10, 22, 60], glowOp: 0.5, dotA: [0, 2.7], dotB: [0, 4.3], w: [3.1, 4.2, 7.6], accent: true, spark: [0, 11]},
  old: {strands: 1, off: [0, 0, 0], glow: [8, 17, 46], glowOp: 0.44, dotA: [0, 2.9], dotB: [0, 4.7], w: [2.8, 3.8, 6.8], accent: false, spark: [0, 12]}
};

/** Glint layers per street type: each has its own dot spacing and rhythm, so lights flash independently. */
const GLINTS = 5;
const GLINT_SPACING = [3.7, 5.3, 7.9, 11.3, 13.7];

/** Layers whose opacity is animated, with the property to animate. */
export const ANIMATED = [];
const track = (id, prop, role, kind = '', n = 0) => { ANIMATED.push({id, prop, role, kind, n}); return id; };

/** Per-state paint (data-driven colours carrying the installation level in their alpha). */
export const festivePaint = (installations) => {
  const gold = festiveColourExpr(installations);
  const warm = festiveColourExpr(installations, {fixed: '#FFF1CC'});
  const white = festiveColourExpr(installations, {fixed: '#FFFFFF'});
  const red = festiveColourExpr(installations, {fixed: PALETTE.red});
  const green = festiveColourExpr(installations, {fixed: PALETTE.green});
  const paint = {'xmas-reflect': {'line-color': gold}};
  FESTIVE_KINDS.forEach((k) => {
    const s = KIND_STYLE[k];
    paint[`xmas-${k}-glow`] = {'line-color': gold};
    for (let i = 0; i < s.strands; i++) {
      paint[`xmas-${k}-wire-${i}`] = {'line-color': gold};
      paint[`xmas-${k}-a-${i}`] = {'line-color': gold};
    }
    for (let n = 0; n < GLINTS; n++) paint[`xmas-${k}-g${n}`] = {'line-color': n % 2 ? white : warm};
    if (s.accent) {
      paint[`xmas-${k}-accr`] = {'line-color': red};
      paint[`xmas-${k}-accg`] = {'line-color': green};
    }
  });
  return paint;
};

/** `kind` of 'reflect' covers bridges + quays. Colour is attached later by festivePaint. */
const xl = (id, kind, paint, animated) => {
  if (animated) track(id, 'line-opacity', animated.role, kind, animated.n || 0);
  return {
    id, type: 'line', source: 'ofm', 'source-layer': 'transportation_name', minzoom: 13,
    filter: inNames(kind === 'reflect' ? [...FESTIVE_KIND_NAMES.bridge, ...FESTIVE_KIND_NAMES.quay] : FESTIVE_KIND_NAMES[kind]),
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': 'rgba(0,0,0,0)', 'line-opacity': animated ? 1 : paint['line-opacity'] ?? 1, ...paint}
  };
};

const kindLayers = (k) => {
  const s = KIND_STYLE[k];
  const layers = [
    xl(`xmas-${k}-glow`, k, {'line-width': zoomStops(s.glow), 'line-blur': zoomStops([s.glow[0] * 0.6, s.glow[1] * 0.7, s.glow[2] * 0.5]), 'line-opacity': s.glowOp}, {role: 'breathe'})
  ];
  for (let i = 0; i < s.strands; i++) {
    const sign = s.strands === 1 ? 0 : i === 0 ? 1 : -1;
    const off = s.strands === 1 ? {} : {'line-offset': offsetExpr(s.off, sign)};
    layers.push(xl(`xmas-${k}-wire-${i}`, k, {'line-width': zoomStops([0.6, 1.1, 2.4]), 'line-opacity': 0.6, ...off}));
    // Steady golden bulbs (the "lit" state of every light).
    layers.push(xl(`xmas-${k}-a-${i}`, k, {'line-width': zoomStops(s.w), 'line-dasharray': [s.dotA[0], s.dotA[1] + i * 0.35], 'line-blur': 0.4, 'line-opacity': 0.78, ...off}));
  }
  // Glints: brief golden / white highlights on a changing subset of the bulbs.
  for (let n = 0; n < GLINTS; n++) {
    const strand = s.strands === 1 ? 0 : n % 2;
    const sign = s.strands === 1 ? 0 : strand === 0 ? 1 : -1;
    const off = s.strands === 1 ? {} : {'line-offset': offsetExpr(s.off, sign)};
    layers.push(xl(`xmas-${k}-g${n}`, k, {
      'line-width': zoomStops(s.w.map((v) => v * 1.7)),
      'line-dasharray': [0, GLINT_SPACING[n]],
      'line-blur': 1.1,
      ...off
    }, {role: 'glint', n}));
  }
  if (s.accent) {
    layers.push(xl(`xmas-${k}-accr`, k, {'line-width': zoomStops(s.w.map((v) => v * 1.0)), 'line-dasharray': [0, 7.3]}, {role: 'acc'}));
    layers.push(xl(`xmas-${k}-accg`, k, {'line-width': zoomStops(s.w.map((v) => v * 1.0)), 'line-dasharray': [0, 9.1]}, {role: 'acc'}));
  }
  return layers;
};

/** Constant opacity values for every animated layer at time t (seconds). */
export const animatedValues = (t) => {
  const phase = (key) => [...key].reduce((a, c) => a + c.charCodeAt(0) * 7.3, 0);
  const out = {};
  ANIMATED.forEach(({id, prop, role, kind, n}) => {
    const ph = phase(kind + role + id.slice(-1));
    let v;
    if (role === 'glint') v = Math.pow(Math.max(0, Math.sin(t * (1.15 + 0.93 * n) + ph * 0.37)), 7);
    else if (role === 'a') v = 0.6 + 0.4 * Math.sin(t * 2.3 + ph);
    else if (role === 'b') v = 0.55 + 0.45 * Math.sin(t * 1.9 + ph + 2.1);
    else if (role === 'acc') v = 0.5 + 0.5 * Math.max(0.3, Math.sin(t * 2.7 + ph + 4));
    else if (role === 'spark') v = Math.pow(Math.max(0, Math.sin(t * 1.15 + ph)), 9);
    else if (role === 'breathe') v = (KIND_BASE[id] ?? 0.5) * (0.84 + 0.16 * Math.sin(t * 0.9 + ph * 0.01));
    else if (role === 'tree') v = 0.62 + 0.38 * Math.sin(t * 1.7 + ph);
    else if (role === 'bokeh') v = 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(t * 1.4 + ph)), 2);
    else if (role === 'water') v = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 1.2 + ph)), 3);
    else v = 1;
    out[id] = {[prop]: Math.max(0, Math.min(1, v))};
  });
  return out;
};
const KIND_BASE = {};
FESTIVE_KINDS.forEach((k) => { KIND_BASE[`xmas-${k}-glow`] = KIND_STYLE[k].glowOp; });
KIND_BASE['xmas-reflect'] = 0.24;
KIND_BASE['xmas-pool'] = 1;
KIND_BASE['inst-pool'] = 1;

const buildLayers = (installations) => {
  ANIMATED.length = 0;
  const L = [];
  const add = (...l) => L.push(...l);

  add({id: 'background', type: 'background', paint: {'background-color': PALETTE.ground}});
  add(
    {id: 'landcover', type: 'fill', source: 'ofm', 'source-layer': 'landcover',
      paint: {'fill-color': ['match', ['get', 'class'], 'wood', PALETTE.wood, 'grass', PALETTE.park, PALETTE.ground], 'fill-opacity': 0.95}},
    {id: 'landuse', type: 'fill', source: 'ofm', 'source-layer': 'landuse',
      paint: {
        'fill-color': ['match', ['get', 'class'],
          'cemetery', PALETTE.wood, 'pitch', PALETTE.wood, 'playground', PALETTE.park,
          'commercial', '#232833', 'industrial', '#161C25', 'residential', '#1D242E', '#1D242E'],
        'fill-opacity': 0.9
      }},
    {id: 'park', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: {'fill-color': PALETTE.park, 'fill-opacity': 0.98}}
  );

  // The lake: deep blue-teal, lighter shallow band, warm shore light, moving sparkle.
  add(
    {id: 'water', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: {'fill-color': PALETTE.water}},
    {id: 'water-shore', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 12.5,
      paint: {
        'line-color': PALETTE.waterShore, 'line-opacity': 0.5,
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 4, 16, 18, 19, 60],
        'line-blur': ['interpolate', ['linear'], ['zoom'], 13, 4, 19, 30]
      }},
    {id: 'water-warm', type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 13,
      paint: {'line-color': PALETTE.lamp, 'line-opacity': 0.2, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 18, 12], 'line-blur': 5}},
    {id: track('water-sparkle-a', 'line-opacity', 'water'), type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 14,
      layout: {'line-cap': 'round'},
      paint: {
        'line-color': '#BFD9FF', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.8, 19, 4.4],
        'line-dasharray': [0, 5], 'line-offset': ['interpolate', ['linear'], ['zoom'], 14, 5, 19, 26], 'line-opacity': 0.4
      }},
    {id: track('water-sparkle-b', 'line-opacity', 'water'), type: 'line', source: 'ofm', 'source-layer': 'water', minzoom: 14,
      layout: {'line-cap': 'round'},
      paint: {
        'line-color': '#FFE6B8', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.6, 19, 4],
        'line-dasharray': [0, 7.3], 'line-offset': ['interpolate', ['linear'], ['zoom'], 14, 9, 19, 44], 'line-opacity': 0.4
      }},
    {id: 'waterway', type: 'line', source: 'ofm', 'source-layer': 'waterway',
      paint: {'line-color': PALETTE.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 6]}}
  );

  // Ordinary roads and AMBIENT light: warm haze along roads, small steady lamps.
  add(
    {id: 'road-haze', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 12.5,
      filter: ['all',
        ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'pedestrian'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {
        'line-color': PALETTE.haze,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.07, 16, 0.2, 19, 0.28],
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 3, 16, 12, 19, 36],
        'line-blur': ['interpolate', ['linear'], ['zoom'], 13, 3, 19, 22]
      }},
    {id: 'road-minor', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['all',
        ['match', ['get', 'class'], ['minor', 'service', 'pedestrian', 'path', 'track'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'brunnel'], 'bridge']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {
        'line-color': ['match', ['get', 'class'], ['path', 'track'], PALETTE.path, PALETTE.road],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.5, 17, 0.95],
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 16, 1.5, 19, 7]
      }},
    {id: 'road-major', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 12,
      filter: ['all',
        ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel'], ['!=', ['get', 'brunnel'], 'bridge']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': PALETTE.roadMajor, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 16, 3, 19, 14]}},
    {id: 'bridge-casing', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'brunnel'], 'bridge'],
      paint: {'line-color': PALETTE.ink, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 7, 19, 26]}},
    {id: 'bridge-core', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'brunnel'], 'bridge'],
      paint: {'line-color': '#62656B', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 16, 4, 19, 17]}},
    {id: 'street-lamps', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 13.6,
      filter: ['all',
        ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'minor', 'pedestrian'], true, false],
        ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: {'line-cap': 'round'},
      paint: {
        'line-color': PALETTE.lamp,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.6, 0.35, 16, 0.7, 18, 0.95],
        'line-width': ['interpolate', ['linear'], ['zoom'], 13.6, 1.6, 16, 2.4, 19, 4],
        'line-dasharray': [0, 5.5],
        'line-blur': 0.7
      }},
    {id: 'building-glow', type: 'line', source: 'ofm', 'source-layer': 'building', minzoom: 14,
      paint: {
        'line-color': '#E0A765',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0.16, 16, 0.3, 18, 0.45],
        'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.6, 18, 2],
        'line-blur': 1
      }}
  );

  // Ground pools of Christmas light (colour alpha = installation level; constant breathing opacity).
  add(
    {id: track('inst-pool', 'circle-opacity', 'breathe'), type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'poolR']),
        'circle-color': ['rgba', 255, 208, 120, ['*', ['get', 'level'], ['get', 'glow'], 0.4]],
        'circle-blur': 1, 'circle-opacity': 1
      }},
    {id: track('xmas-pool', 'circle-opacity', 'breathe'), type: 'circle', source: 'xmas', filter: ['==', ['get', 'kind'], 'pool'],
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']),
        'circle-color': ['rgba', 255, 208, 120, ['*', ['get', 'level'], ['get', 'o']]],
        'circle-blur': 0.9, 'circle-opacity': 1
      }}
  );

  // Christmas lines and their reflection on the lake.
  add(xl('xmas-reflect', 'reflect', {
    'line-width': ['interpolate', ['linear'], ['zoom'], 14, 34, 17, 100, 19, 240],
    'line-blur': ['interpolate', ['linear'], ['zoom'], 14, 22, 19, 120], 'line-opacity': 0.24
  }, {role: 'breathe'}));
  FESTIVE_KINDS.forEach((k) => add(...kindLayers(k)));

  // Buildings: slate façade with warm ambient windows and shopfronts, lighter roof cap.
  add(
    {id: 'buildings', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 13,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8],
          0, '#3C3B3D', 12, '#393E44', 25, PALETTE.facade, 60, '#3A4654', 100, '#425060'],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': true
      }},
    // Ambient lit windows: a pseudo-random third of buildings glow warm, another third cooler.
    {id: 'building-windows-a', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 14,
      filter: ['all', ['!=', ['get', 'hide_3d'], true], ['==', ['%', ['id'], 3], 0]],
      paint: {
        'fill-extrusion-color': '#E8A24E',
        'fill-extrusion-height': ['min', ['coalesce', ['get', 'render_height'], 8], 18],
        'fill-extrusion-base': ['min', ['coalesce', ['get', 'render_min_height'], 0], 3],
        'fill-extrusion-opacity': 0.34, 'fill-extrusion-vertical-gradient': false
      }},
    {id: 'building-windows-b', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 14,
      filter: ['all', ['!=', ['get', 'hide_3d'], true], ['==', ['%', ['id'], 3], 1]],
      paint: {
        'fill-extrusion-color': '#F4D9A6',
        'fill-extrusion-height': ['min', ['coalesce', ['get', 'render_height'], 8], 12],
        'fill-extrusion-base': ['min', ['coalesce', ['get', 'render_min_height'], 0], 2],
        'fill-extrusion-opacity': 0.2, 'fill-extrusion-vertical-gradient': false
      }},
    {id: 'building-shopfronts', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 14.5,
      filter: ['all', ['!=', ['get', 'hide_3d'], true], ['==', ['coalesce', ['get', 'render_min_height'], 0], 0]],
      paint: {
        'fill-extrusion-color': '#C98A48',
        'fill-extrusion-height': ['min', ['coalesce', ['get', 'render_height'], 8], 5],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.42, 'fill-extrusion-vertical-gradient': false
      }},
    {id: 'building-roofs', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', minzoom: 14,
      filter: ['all', ['!=', ['get', 'hide_3d'], true], ['>', ['coalesce', ['get', 'render_height'], 8], 6]],
      paint: {
        'fill-extrusion-color': PALETTE.roof,
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['max', ['-', ['coalesce', ['get', 'render_height'], 8], 1.4], ['coalesce', ['get', 'render_min_height'], 0]],
        'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false
      }}
  );

  // Trees and chalets: static bodies; golden lights in three twinkling groups.
  add({
    id: 'xmas-bodies', type: 'fill-extrusion', source: 'xmas', filter: ['in', ['get', 'kind'], ['literal', ['body', 'wall', 'roof']]],
    paint: {
      'fill-extrusion-color': ['match', ['get', 'kind'],
        'body', ['interpolate', ['linear'], ['get', 'level'], 0, '#1F3A2C', 1, '#4C9A57'],
        'wall', ['interpolate', ['linear'], ['get', 'level'], 0, '#3A3330', 1, '#C47C40'],
        'roof', '#E4DFD4',
        '#888888'],
      'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'],
      'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true
    }
  });
  [0, 1, 2].forEach((g) => add({
    id: track(`xmas-lights-${g}`, 'fill-extrusion-opacity', 'tree', `t${g}`), type: 'fill-extrusion', source: 'xmas',
    filter: ['all', ['in', ['get', 'kind'], ['literal', ['band', 'star']]], ['==', ['get', 'grp'], g], ['>', ['get', 'level'], 0]],
    paint: {
      'fill-extrusion-color': ['match', ['get', 'kind'], 'star', '#FFF3C4', PALETTE.christmas],
      'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'],
      'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false
    }
  }));
  [0, 1, 2].forEach((g) => add({
    id: track(`xmas-bokeh-${g}`, 'circle-opacity', 'bokeh', `b${g}`), type: 'circle', source: 'xmas',
    filter: ['all', ['==', ['get', 'kind'], 'spark'], ['==', ['get', 'grp'], g], ['>', ['get', 'level'], 0]],
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 2.2, 17, 4.2, 19, 7],
      'circle-color': g === 1 ? '#FFFFFF' : '#FFE08A',
      'circle-blur': 0.55, 'circle-opacity': 1, 'circle-pitch-alignment': 'viewport'
    }
  }));

  // Pin footprints (dimmed when the faults filter is active).
  add(
    {id: 'foot-halo', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 7, 15, 12, 17, 30, 19, 96],
        'circle-color': ['get', 'colour'], 'circle-blur': 0.9,
        'circle-opacity': ['case', ['get', 'dim'], 0.05, 0.22]
      }},
    {id: 'foot-core', type: 'circle', source: 'inst',
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 2.2, 15, 3.8, 17, 9.5, 19, 30],
        'circle-color': ['get', 'colour'],
        'circle-opacity': ['case', ['get', 'dim'], 0.25, 0.85],
        'circle-stroke-color': '#FFF3D6', 'circle-stroke-width': 1, 'circle-stroke-opacity': 0.6
      }},
    {id: 'alert-ping', type: 'circle', source: 'inst', filter: ['get', 'alert'],
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 10, 19, 120],
        'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ['get', 'colour'],
        'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.6
      }},
    {id: 'sel-fill', type: 'circle', source: 'sel',
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']), 'circle-color': ['get', 'colour'], 'circle-blur': 0.6, 'circle-opacity': 0.2
      }},
    {id: 'sel-ring', type: 'circle', source: 'sel',
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']), 'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': '#FFD58A', 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.8
      }}
  );

  // Jet d'Eau: coloured light on the lake + simple plume (fallback renderer).
  add(
    {id: 'jet-glow', type: 'circle', source: 'jet', filter: ['in', ['get', 'kind'], ['literal', ['base', 'core']]],
      paint: {
        'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map',
        'circle-radius': metres(['get', 'r']), 'circle-color': ['get', 'c'], 'circle-blur': 1, 'circle-opacity': ['get', 'o']
      }},
    {id: 'jet-plume', type: 'fill-extrusion', source: 'jet', filter: ['==', ['get', 'kind'], 'plume'],
      layout: {visibility: 'none'},
      paint: {
        'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'],
        'fill-extrusion-opacity': 0.5, 'fill-extrusion-vertical-gradient': true
      }}
  );

  // Operational labels and pins (kept smaller than the decorations they serve).
  add(
    labelLayer('lbl-other', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']], ['!', ['get', 'landmark']]], 15.9),
    labelLayer('lbl-landmark', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']], ['get', 'landmark']], 14.6),
    pinLayer('pins', ['all', ['!', ['get', 'sel']], ['!', ['get', 'alert']]], 0.8),
    pinLayer('pins-alert', ['all', ['!', ['get', 'sel']], ['get', 'alert']], ['case', ['get', 'emph'], 1.08, 0.9]),
    pinLayer('pins-sel', ['get', 'sel'], 1.05),
    labelLayer('lbl-alert', ['all', ['!', ['get', 'sel']], ['get', 'alert']], 14.2),
    labelLayer('lbl-sel', ['get', 'sel'], 0, true)
  );

  // Level colours for the Christmas lines.
  const paint = festivePaint(installations);
  L.forEach((l) => { if (paint[l.id]) Object.assign(l.paint, paint[l.id]); });
  return L;
};

export const buildStyle = (installations) => ({
  version: 8,
  name: MAP.styleName,
  glyphs: MAP.glyphs,
  sources: {
    ofm: {type: 'vector', url: MAP.vectorTiles},
    inst: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    sel: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    jet: {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
    xmas: {type: 'geojson', data: {type: 'FeatureCollection', features: []}}
  },
  // Warm city haze on the horizon instead of dead black.
  sky: {
    'sky-color': '#0B1424', 'horizon-color': '#6A5444', 'fog-color': '#2A2230',
    'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.75, 'fog-ground-blend': 0.3
  },
  // A fixed, cool moonlight from the south-west gives façades real contrast.
  light: {anchor: 'map', position: [1.6, 225, 38], color: '#DCE5F5', intensity: 0.6},
  layers: buildLayers(installations)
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
    },
    paint: {'icon-opacity': ['case', ['get', 'dim'], 0.28, 1]}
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
      'text-halo-blur': 0.6,
      'text-opacity': ['case', ['get', 'dim'], 0.3, 1]
    }
  };
}

/**
 * Builders that turn the operational state (installations, Jet d'Eau) into
 * map data and style expressions. No rendering here.
 *
 * Christmas decorations are looked up by installation id: an installation's
 * `illumination.level` (and optional `festiveColour`) drives ITS decorations
 * only. Status never influences decorations directly.
 *
 * IMPORTANT (rendering reliability): per-installation levels are encoded in
 * the ALPHA of data-driven colours. Everything that animates (twinkle,
 * breathing) is a plain constant opacity on its own layer, so animation never
 * touches a data-driven property. Updating a data-driven paint property makes
 * MapLibre reload the whole vector source.
 */
import {
  STATUS_META, FESTIVE_COLOUR, FESTIVE_LINES, FESTIVE_TREES, FESTIVE_MARKETS
} from '../constants/geneva-config.js';

const M_PER_DEG_LAT = 111320;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const fc = (features) => ({type: 'FeatureCollection', features});
const point = (lng, lat, properties) => ({type: 'Feature', properties, geometry: {type: 'Point', coordinates: [lng, lat]}});
const poly = (coords, properties) => ({type: 'Feature', properties, geometry: {type: 'Polygon', coordinates: [coords]}});

const dLng = (m, lat) => m / (M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180));
const dLat = (m) => m / M_PER_DEG_LAT;

/** Regular polygon ring around lng/lat, radius in metres. */
const ring = (lng, lat, r, steps = 14) => {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([lng + Math.cos(a) * dLng(r, lat), lat + Math.sin(a) * dLat(r)]);
  }
  return pts;
};

/** Rotated rectangle (w x d metres, angle in degrees clockwise from north). */
const rect = (lng, lat, w, d, angle) => {
  const a = (angle * Math.PI) / 180;
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
  return corners.map(([x, y]) => {
    const e = x * Math.cos(a) + y * Math.sin(a);
    const n = -x * Math.sin(a) + y * Math.cos(a);
    return [lng + dLng(e, lat), lat + dLat(n)];
  });
};

/** Small deterministic generator so decorations are identical on every load. */
const rng = (seed) => {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
};

export const statusColour = (status) => (STATUS_META[status] || STATUS_META.operational).colour;

const byId = (installations, id) => installations.find((i) => i.id === id);
const levelOf = (installations, id) => clamp01(byId(installations, id)?.illumination.level ?? 0);
const colourOf = (installations, id) => byId(installations, id)?.festiveColour || FESTIVE_COLOUR;

const hexRgb = (hex) => {
  const h = String(hex).replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(f, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/* ---------- operational pins ---------- */

/**
 * `statusLabel` maps a status to its translated label.
 * `highlight` (array of ids) dims every other pin when non-empty.
 */
export const installationsGeoJSON = (installations, selectedId, statusLabel, highlight = []) => {
  const filtering = highlight.length > 0;
  return fc(installations.map((i) => {
    const alert = i.status === 'degraded' || i.status === 'offline';
    const sel = i.id === selectedId;
    const emph = filtering && highlight.includes(i.id);
    return point(i.lng, i.lat, {
      id: i.id,
      name: i.name,
      status: i.status,
      statusLabel: statusLabel(i.status),
      colour: statusColour(i.status),
      sel,
      alert,
      emph,
      dim: filtering && !emph && !sel,
      landmark: Boolean(i.labelOverview),
      level: clamp01(i.illumination.level),
      glow: i.illumination.glow ?? 0.4,
      poolR: i.poolRadiusM
    });
  }));
};

export const selectionGeoJSON = (inst) =>
  inst ? fc([point(inst.lng, inst.lat, {r: Math.max(26, inst.poolRadiusM * 0.45), colour: statusColour(inst.status)})]) : fc([]);

/* ---------- festive lines: colour-with-alpha expressions keyed by street / bridge name ---------- */

export const FESTIVE_KINDS = ['bridge', 'quay', 'shop', 'old'];
export const FESTIVE_NAMES = FESTIVE_LINES.flatMap((f) => f.names);
export const FESTIVE_KIND_NAMES = Object.fromEntries(
  FESTIVE_KINDS.map((k) => [k, FESTIVE_LINES.filter((f) => f.kind === k).flatMap((f) => f.names)]));

const nameKey = ['coalesce', ['get', 'name'], ''];
const TRANSPARENT = ['rgba', 0, 0, 0, 0];

/**
 * match(name) -> an rgba colour whose alpha is the owning installation's level.
 * `fixed` gives a constant rgb; otherwise the installation's festive colour is used.
 * Only `kinds` are included; other names fall through to transparent.
 */
export const festiveColourExpr = (installations, {fixed = null, kinds = FESTIVE_KINDS} = {}) => {
  const arms = FESTIVE_LINES.filter((f) => kinds.includes(f.kind)).flatMap((f) => {
    const [r, g, b] = fixed ? hexRgb(fixed) : hexRgb(colourOf(installations, f.installation));
    return [f.names, ['rgba', r, g, b, Number(levelOf(installations, f.installation).toFixed(3))]];
  });
  return arms.length ? ['match', nameKey, ...arms, TRANSPARENT] : TRANSPARENT;
};

/* ---------- trees, chalets and sparkle points ---------- */

export const festiveObjectsGeoJSON = (installations) => {
  const features = [];
  const rnd = rng(20261125);

  FESTIVE_TREES.forEach((t, ti) => {
    const grp = ti % 3;
    const level = levelOf(installations, t.installation);
    const s = t.scale;
    const tiers = [
      {r: 4.8 * s, b: 0, h: 5.4 * s},
      {r: 3.8 * s, b: 5.0 * s, h: 9.8 * s},
      {r: 2.8 * s, b: 9.4 * s, h: 13.6 * s},
      {r: 1.7 * s, b: 13.2 * s, h: 16.8 * s}
    ];
    tiers.forEach((tier) => {
      features.push(poly(ring(t.lng, t.lat, tier.r, 10), {kind: 'body', b: tier.b, h: tier.h, level, grp}));
      // Two golden bands of lights per tier, thicker than before so they read from above.
      [0.18, 0.62].forEach((f) => {
        const base = tier.b + (tier.h - tier.b) * f;
        features.push(poly(ring(t.lng, t.lat, tier.r + 0.7, 10), {kind: 'band', b: base, h: base + 0.75 * s, level, grp}));
      });
    });
    features.push(poly(ring(t.lng, t.lat, 1.1 * s, 6), {kind: 'star', b: 16.8 * s, h: 19.4 * s, level, grp}));
    features.push(point(t.lng, t.lat, {kind: 'pool', r: 48 * s, o: 0.75, level}));
    // Bokeh of fairy lights around the tree.
    for (let k = 0; k < 9; k++) {
      const a = rnd() * Math.PI * 2;
      const d = (2 + rnd() * 7) * s;
      features.push(point(t.lng + dLng(Math.cos(a) * d, t.lat), t.lat + dLat(Math.sin(a) * d), {kind: 'spark', grp: (grp + k) % 3, level}));
    }
  });

  FESTIVE_MARKETS.forEach((m) => {
    const level = levelOf(installations, m.installation);
    const a = (m.angle * Math.PI) / 180;
    const sp = 8.5;
    for (let row = 0; row < m.rows; row++) {
      for (let col = 0; col < m.cols; col++) {
        const x = (col - (m.cols - 1) / 2) * sp;
        const y = (row - (m.rows - 1) / 2) * sp * 1.15;
        const e = x * Math.cos(a) + y * Math.sin(a);
        const n = -x * Math.sin(a) + y * Math.cos(a);
        const lng = m.lng + dLng(e, m.lat);
        const lat = m.lat + dLat(n);
        features.push(poly(rect(lng, lat, 5.2, 3.6, m.angle), {kind: 'wall', b: 0, h: 3.1, level}));
        features.push(poly(rect(lng, lat, 5.9, 4.3, m.angle), {kind: 'roof', b: 3.1, h: 4.4, level}));
        features.push(point(lng, lat, {kind: 'pool', r: 13, o: 0.7, level}));
        features.push(point(lng + dLng(rnd() * 5 - 2.5, lat), lat + dLat(rnd() * 4 - 2), {kind: 'spark', grp: (row + col) % 3, level}));
      }
    }
    features.push(point(m.lng, m.lat, {kind: 'pool', r: 16 + m.cols * 9, o: 0.45, level}));
    for (let k = 0; k < 14; k++) {
      features.push(point(m.lng + dLng((rnd() - 0.5) * m.cols * 10, m.lat), m.lat + dLat((rnd() - 0.5) * m.rows * 12, m.lat), {kind: 'spark', grp: k % 3, level}));
    }
  });

  return fc(features);
};

/* ---------- Jet d'Eau ---------- */

/**
 * Ground-plane parts of the fountain (reflection + core light on the lake) and
 * a simple tapering plume used when the WebGL particle layer is not running.
 * Colour and brightness come from state.
 */
export const jetGeoJSON = (inst, jet) => {
  if (!inst || !jet) return fc([]);
  const b = jet.on === false ? 0 : Math.min(1, Math.max(0, jet.brightness));
  const c = jet.colour;
  const H = jet.heightM || 160;
  const tiers = 10;
  const plume = [];
  for (let i = 0; i < tiers; i++) {
    const f0 = i / tiers;
    const f1 = (i + 1) / tiers;
    const r = 4.4 - 3.2 * f0 + (i % 2 ? 0.5 : 0);
    plume.push(poly(ring(inst.lng, inst.lat, r, 12), {kind: 'plume', c, b: H * f0, h: H * f1}));
  }
  return fc([
    point(inst.lng, inst.lat, {kind: 'base', r: 70, c, o: b * 0.16}),
    point(inst.lng, inst.lat, {kind: 'core', r: 20, c, o: b * 0.3}),
    ...plume
  ]);
};

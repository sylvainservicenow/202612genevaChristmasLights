/**
 * Builders that turn the operational state (installations, Jet d'Eau) into
 * map data and style expressions. No rendering here.
 *
 * Christmas decorations are looked up by installation id: an installation's
 * `illumination.level` (and optional `festiveColour`) drives ITS decorations
 * only. Status never influences decorations directly.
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

export const statusColour = (status) => (STATUS_META[status] || STATUS_META.operational).colour;

const byId = (installations, id) => installations.find((i) => i.id === id);
const levelOf = (installations, id) => clamp01(byId(installations, id)?.illumination.level ?? 0);
const colourOf = (installations, id) => byId(installations, id)?.festiveColour || FESTIVE_COLOUR;

/* ---------- operational pins ---------- */

/** `statusLabel` maps a status to its translated label. */
export const installationsGeoJSON = (installations, selectedId, statusLabel) =>
  fc(installations.map((i) => {
    const alert = i.status === 'degraded' || i.status === 'offline';
    const sel = i.id === selectedId;
    return point(i.lng, i.lat, {
      id: i.id,
      name: i.name,
      status: i.status,
      statusLabel: statusLabel(i.status),
      colour: statusColour(i.status),
      sel,
      alert,
      landmark: Boolean(i.labelOverview),
      level: clamp01(i.illumination.level),
      glow: i.illumination.glow ?? 0.4,
      poolR: i.poolRadiusM
    });
  }));

export const selectionGeoJSON = (inst) =>
  inst ? fc([point(inst.lng, inst.lat, {r: Math.max(26, inst.poolRadiusM * 0.45), colour: statusColour(inst.status)})]) : fc([]);

/* ---------- festive lines: style expressions keyed by street / bridge name ---------- */

export const FESTIVE_KINDS = ['bridge', 'quay', 'shop', 'old'];
export const FESTIVE_NAMES = FESTIVE_LINES.flatMap((f) => f.names);
export const FESTIVE_KIND_NAMES = Object.fromEntries(
  FESTIVE_KINDS.map((k) => [k, FESTIVE_LINES.filter((f) => f.kind === k).flatMap((f) => f.names)]));

const nameKey = ['coalesce', ['get', 'name'], ''];

/** match(name) -> per-installation value; unknown names get `fallback`. */
const nameMatch = (installations, valueOf, fallback) => {
  const arms = FESTIVE_LINES.flatMap((f) => [f.names, valueOf(installations, f.installation)]);
  return ['match', nameKey, ...arms, fallback];
};

export const festiveLevelExpr = (installations) => nameMatch(installations, levelOf, 0);
export const festiveColourExpr = (installations) => nameMatch(installations, colourOf, FESTIVE_COLOUR);

/* ---------- trees and chalets (extrusions + ground pools) ---------- */

export const festiveObjectsGeoJSON = (installations) => {
  const features = [];

  FESTIVE_TREES.forEach((t, ti) => {
    const grp = ti % 3;
    const level = levelOf(installations, t.installation);
    const s = t.scale;
    const tiers = [
      {r: 4.2 * s, b: 0, h: 5.2 * s},
      {r: 3.3 * s, b: 5.2 * s, h: 9.6 * s},
      {r: 2.4 * s, b: 9.6 * s, h: 13.4 * s},
      {r: 1.4 * s, b: 13.4 * s, h: 16.6 * s}
    ];
    tiers.forEach((tier) => {
      features.push(poly(ring(t.lng, t.lat, tier.r, 10), {kind: 'body', b: tier.b, h: tier.h, level, grp}));
      // A thin golden band of lights wrapped around the lower edge of each tier.
      features.push(poly(ring(t.lng, t.lat, tier.r + 0.45, 10), {kind: 'band', b: tier.b + 0.5 * s, h: tier.b + 1.1 * s, level, grp}));
    });
    features.push(poly(ring(t.lng, t.lat, 0.8 * s, 6), {kind: 'star', b: 16.6 * s, h: 18.4 * s, level, grp}));
    features.push(point(t.lng, t.lat, {kind: 'pool', r: 30 * s, o: 0.55, level}));
  });

  FESTIVE_MARKETS.forEach((m) => {
    const level = levelOf(installations, m.installation);
    const a = (m.angle * Math.PI) / 180;
    const sp = 8.5; // metres between chalets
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
        features.push(point(lng, lat, {kind: 'pool', r: 11, o: 0.55, level}));
      }
    }
    features.push(point(m.lng, m.lat, {kind: 'pool', r: 12 + m.cols * 8, o: 0.32, level}));
  });

  return fc(features);
};

/* ---------- Jet d'Eau ---------- */

/**
 * Ground-plane parts of the fountain: a wide soft reflection and a tight
 * bright core on the lake, plus a simple extrusion plume used ONLY if the
 * WebGL particle layer cannot start. Colour and brightness come from state.
 */
export const jetGeoJSON = (inst, jet) => {
  if (!inst || !jet) return fc([]);
  const b = jet.on === false ? 0 : Math.min(1, Math.max(0, jet.brightness));
  const c = jet.colour;
  const plume = [
    {r: 4.0, b: 0, h: 50},
    {r: 2.8, b: 50, h: 100},
    {r: 1.6, b: 100, h: 145}
  ].map((s) => poly(ring(inst.lng, inst.lat, s.r, 16), {kind: 'plume', c, b: s.b, h: s.h}));
  return fc([
    point(inst.lng, inst.lat, {kind: 'base', r: 120, c, o: b * 0.5}),
    point(inst.lng, inst.lat, {kind: 'core', r: 38, c, o: b * 0.85}),
    ...plume
  ]);
};

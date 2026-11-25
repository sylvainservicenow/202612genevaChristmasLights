/**
 * GeoJSON builders: turn the operational state (installations, Jet d'Eau)
 * into the map's overlay sources. No rendering here, only data.
 */
import {STATUS_META} from '../constants/geneva-config.js';

const M_PER_DEG_LAT = 111320;

/** Circle polygon (ring) around lng/lat with a radius in metres. */
const ring = (lng, lat, radiusM, steps = 18) => {
  const dLat = radiusM / M_PER_DEG_LAT;
  const dLng = radiusM / (M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat]);
  }
  return [pts];
};

const fc = (features) => ({type: 'FeatureCollection', features});
const point = (lng, lat, properties) => ({type: 'Feature', properties, geometry: {type: 'Point', coordinates: [lng, lat]}});

export const statusColour = (status) => (STATUS_META[status] || STATUS_META.operational).colour;

export const installationsGeoJSON = (installations) =>
  fc(installations.map((i) =>
    point(i.lng, i.lat, {
      id: i.id,
      colour: statusColour(i.status),
      level: Math.max(0, Math.min(1, i.illumination.level)),
      glow: i.illumination.glow ?? 0.4,
      poolR: i.poolRadiusM
    })));

export const selectionGeoJSON = (inst) =>
  inst ? fc([point(inst.lng, inst.lat, {r: Math.max(26, inst.poolRadiusM * 0.45), colour: statusColour(inst.status)})]) : fc([]);

/** Jet d'Eau: ground glow + three tapering extrusions up to ~140 m. */
export const jetGeoJSON = (inst, jet) => {
  if (!inst || !jet) return fc([]);
  const c = jet.colour;
  const plume = [
    {r: 5.0, b: 0, h: 48},
    {r: 3.4, b: 48, h: 98},
    {r: 1.9, b: 98, h: 140}
  ].map((s) => ({
    type: 'Feature',
    properties: {kind: 'plume', c, b: s.b, h: s.h},
    geometry: {type: 'Polygon', coordinates: ring(inst.lng, inst.lat, s.r)}
  }));
  return fc([point(inst.lng, inst.lat, {kind: 'base', r: 46, c, o: Math.min(1, jet.brightness) * 0.55}), ...plume]);
};

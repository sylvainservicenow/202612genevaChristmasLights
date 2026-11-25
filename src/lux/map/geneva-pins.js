/**
 * Pin icons for the native MapLibre symbol layers.
 *
 * One image per operational status, drawn once on a canvas: a lit round head
 * with a star, a thin stem, and a soft glow. Because they are map images
 * (not DOM markers) MapLibre keeps them anchored to their coordinates, at a
 * constant screen size, upright at any pitch or bearing.
 */
import {STATUS_META} from '../constants/geneva-config.js';

const W = 112; // device px (pixelRatio 2 => 56 css px wide)
const H = 128; // 64 css px tall
const CX = W / 2;
const HEAD_Y = 44;
const HEAD_R = 30;

const mix = (hex, other, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex);
  const b = p(other);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
};

const drawPin = (colour) => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  // Stem: fades towards the ground point at the bottom of the image.
  const stem = g.createLinearGradient(0, HEAD_Y + HEAD_R - 4, 0, H - 2);
  stem.addColorStop(0, colour);
  stem.addColorStop(1, 'rgba(255,255,255,0)');
  g.strokeStyle = stem;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(CX, HEAD_Y + HEAD_R - 2);
  g.lineTo(CX, H - 3);
  g.stroke();

  // Dark disc with a restrained status glow.
  g.shadowColor = colour;
  g.shadowBlur = 20;
  g.fillStyle = 'rgba(5,10,28,0.72)';
  g.beginPath();
  g.arc(CX, HEAD_Y, HEAD_R + 6, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;

  // Head.
  const grad = g.createRadialGradient(CX - 9, HEAD_Y - 11, 4, CX, HEAD_Y, HEAD_R);
  grad.addColorStop(0, mix(colour, '#ffffff', 0.55));
  grad.addColorStop(0.6, colour);
  grad.addColorStop(1, mix(colour, '#000000', 0.35));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(CX, HEAD_Y, HEAD_R, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#FFF3D6';
  g.stroke();

  // Four-point star.
  g.fillStyle = '#FFF8E6';
  g.beginPath();
  const s = 15;
  g.moveTo(CX, HEAD_Y - s);
  g.quadraticCurveTo(CX + 3, HEAD_Y - 3, CX + s, HEAD_Y);
  g.quadraticCurveTo(CX + 3, HEAD_Y + 3, CX, HEAD_Y + s);
  g.quadraticCurveTo(CX - 3, HEAD_Y + 3, CX - s, HEAD_Y);
  g.quadraticCurveTo(CX - 3, HEAD_Y - 3, CX, HEAD_Y - s);
  g.fill();

  return g.getImageData(0, 0, W, H);
};

export const registerPinImages = (map) => {
  Object.entries(STATUS_META).forEach(([status, meta]) => {
    const id = `pin-${status}`;
    if (!map.hasImage(id)) map.addImage(id, drawPin(meta.colour), {pixelRatio: 2});
  });
};

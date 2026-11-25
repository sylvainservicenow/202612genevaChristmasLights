import {html, css, nothing, isServer} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {classMap} from 'lit/directives/class-map.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {SCHEDULE} from '../../../constants/geneva-config.js';

const PLATE = '/aiux/geneva-noel-360/public/images/jet-deau-plate.jpg';
// The plate is 2048x1366 (2x of a 1024x683 reference); all scene geometry is in the 1024x683 space.
const PW = 1024;
const PH = 683;
const BASE = {x: 246, y: 474};   // where the fountain leaves the lake
const HEIGHT = 415;              // plume height in plate pixels
const TOP_BIAS = 0.1;            // keep the plume top in view when the viewport is wider than the plate

const PRESETS = [
  {id: 'red', label: 'Christmas red', colour: '#FF2038'},
  {id: 'green', label: 'Green', colour: '#1FBF63'},
  {id: 'blue', label: 'Blue', colour: '#308CFF'},
  {id: 'gold', label: 'Warm gold', colour: '#FFC24D'},
  {id: 'white', label: 'White', colour: '#FFFFFF'}
];

const rgbOf = (hex) => {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

const rng = (seed) => {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
};

const STATUS_COPY = {
  pending: {label: 'Sending…', tone: 'warn'},
  accepted: {label: 'Accepted by Home Assistant', tone: 'ok'},
  failed: {label: 'Failed', tone: 'bad'},
  unavailable: {label: 'Unavailable', tone: 'bad'},
  'not-configured': {label: 'Not configured', tone: 'warn'}
};

/**
 * Dedicated Jet d'Eau experience (GN-001).
 *
 * Layers: a photographic plate WITHOUT the fountain, and a live canvas that renders the
 * water, spray, mist, base light, lake reflection and a coloured wash. The canvas reads
 * the shared lighting state (`jet`), so recolouring or dimming never touches the water
 * animation, and switching the lights off leaves the water running.
 * The panel emits `gn-lighting` ({patch, commit}); the page routes it to the shared store.
 */
@customElement('geneva-jet-scene')
export default class GenevaJetScene extends AIUXElement {
  @property({type: Boolean, reflect: true}) open = false;
  @property({attribute: false}) jet = null;
  @property({attribute: false}) installation = null;
  @property({attribute: false}) lighting = null;
  @property({type: Number}) powerKw = 0;
  @property({type: Number}) now = 0;

  @state() _geo = {w: 1, h: 1, ox: 0, oy: 0, k: 1};

  static styles = css`
    :host {
      position: absolute;
      inset: 0;
      z-index: 8;
      display: block;
      overflow: hidden;
      background: #04070d;
      opacity: 0;
      visibility: hidden;
      transform: scale(1.035);
      transition: opacity 0.8s ease, transform 1.1s cubic-bezier(0.22, 0.7, 0.1, 1), visibility 0s linear 0.8s;
    }
    :host([open]) {
      opacity: 1;
      visibility: visible;
      transform: none;
      transition: opacity 0.8s ease, transform 1.1s cubic-bezier(0.22, 0.7, 0.1, 1), visibility 0s;
    }
    .plate { position: absolute; max-width: none; user-select: none; pointer-events: none; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .wash {
      position: absolute;
      inset: 0;
      pointer-events: none;
      mix-blend-mode: screen;
    }
    .vignette {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(ellipse 120% 100% at 42% 48%, transparent 55%, rgba(3, 6, 12, 0.55) 100%),
        linear-gradient(to right, rgba(3, 6, 12, 0.0) 55%, rgba(3, 6, 12, 0.55) 100%);
    }
    .title {
      position: absolute;
      left: 28px;
      top: 22px;
      display: flex;
      align-items: center;
      gap: 14px;
      z-index: 3;
    }
    .back {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 9px 14px 9px 11px;
      font: 600 12.5px/1 system-ui, sans-serif;
      color: #fff1d2;
      background: rgba(16, 25, 37, 0.8);
      border: 1px solid rgba(255, 208, 120, 0.4);
      border-radius: 12px;
      backdrop-filter: blur(14px);
      cursor: pointer;
    }
    .back:hover { background: rgba(255, 208, 120, 0.18); }
    .back:focus-visible { outline: 2px solid #ffd078; outline-offset: 2px; }
    .heading { text-shadow: 0 2px 18px rgba(0, 0, 0, 0.8); }
    .heading b { display: block; font: 400 26px/1 'Iowan Old Style', 'Palatino Linotype', Georgia, serif; color: #fff7e8; }
    .heading span { display: block; margin-top: 6px; font: 600 10px/1 system-ui, sans-serif; letter-spacing: 0.22em; text-transform: uppercase; color: #c9d6f2; }

    /* ---------- control panel ---------- */
    .panel {
      position: absolute;
      top: 16px;
      right: 16px;
      bottom: 16px;
      width: 392px;
      z-index: 4;
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 20px 20px 16px;
      overflow: auto;
      background: rgba(16, 25, 37, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 18px;
      backdrop-filter: blur(16px) saturate(1.2);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.4);
      font-variant-numeric: tabular-nums;
    }
    .p-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .p-id { font-size: 10.5px; letter-spacing: 0.18em; color: #8ea0c7; text-transform: uppercase; }
    .panel h2 { margin: 5px 0 0; font: 400 25px/1.1 'Iowan Old Style', 'Palatino Linotype', Georgia, serif; color: #fff7e8; }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 11px 5px 9px;
      font-size: 11.5px;
      font-weight: 600;
      color: #fff;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid var(--c, rgba(255, 255, 255, 0.2));
      white-space: nowrap;
    }
    .chip i { width: 7px; height: 7px; border-radius: 50%; background: var(--c, #8ea0c7); box-shadow: 0 0 8px var(--c, transparent); }
    .sec { display: grid; gap: 9px; }
    .sec + .sec { padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
    .lab { font: 600 9.5px/12px system-ui, sans-serif; letter-spacing: 0.16em; text-transform: uppercase; color: #8ea0c7; display: flex; justify-content: space-between; align-items: center; }
    .lab em { font-style: normal; font-weight: 500; letter-spacing: 0.04em; text-transform: none; color: #aebbd9; font-size: 11.5px; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 13px; color: #d7e0f5; }
    .row b { color: #fff; font-weight: 600; }
    .muted { color: #8ea0c7; font-size: 12px; }

    .switch {
      position: relative;
      width: 52px;
      height: 28px;
      padding: 0;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      cursor: pointer;
      transition: background 0.2s ease;
    }
    .switch::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #dbe5fb;
      transition: transform 0.2s ease, background 0.2s ease;
    }
    .switch.on { background: rgba(255, 208, 120, 0.34); border-color: rgba(255, 208, 120, 0.7); }
    .switch.on::after { transform: translateX(24px); background: #ffd078; }
    .switch:focus-visible { outline: 2px solid #ffd078; outline-offset: 2px; }

    .swatches { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .sw {
      width: 34px;
      height: 34px;
      padding: 0;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.25);
      background: var(--c);
      cursor: pointer;
      box-shadow: 0 0 14px color-mix(in srgb, var(--c) 45%, transparent);
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .sw:hover { transform: scale(1.1); }
    .sw.sel { border-color: #fff; box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.18), 0 0 16px color-mix(in srgb, var(--c) 60%, transparent); }
    .sw:focus-visible { outline: 2px solid #ffd078; outline-offset: 3px; }
    .custom { position: relative; width: 34px; height: 34px; border-radius: 50%; overflow: hidden; border: 2px dashed rgba(255, 255, 255, 0.35); }
    .custom input { position: absolute; inset: -8px; width: 60px; height: 60px; padding: 0; border: 0; background: none; cursor: pointer; }
    .custom.sel { border: 2px solid #fff; }

    input[type='range'] { width: 100%; accent-color: #ffd078; height: 28px; cursor: pointer; }
    .cfg { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: rgba(255, 255, 255, 0.08); border-radius: 10px; overflow: hidden; }
    .cfg div { padding: 9px 12px; background: rgba(16, 25, 37, 0.95); font-size: 12.5px; color: #fff; }
    .cfg small { display: block; margin-bottom: 4px; font: 600 9px/11px system-ui, sans-serif; letter-spacing: 0.15em; text-transform: uppercase; color: #8ea0c7; }
    .dot { display: inline-block; width: 10px; height: 10px; margin-right: 6px; border-radius: 50%; vertical-align: -1px; background: var(--c); box-shadow: 0 0 8px var(--c); }
    .bar { height: 5px; border-radius: 4px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
    .bar i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, #35c98a, #7be8b6); }
    .cmd { padding: 10px 12px; border-radius: 10px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); display: grid; gap: 6px; font-size: 12px; color: #c4d0ea; }
    .cmd .st { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .tone-ok { --c: #3ddc97; }
    .tone-warn { --c: #ffb547; }
    .tone-bad { --c: #ff6b78; }
    .tone-idle { --c: #8ea0c7; }
    .grow { flex: 1; }

    @media (prefers-reduced-motion: reduce) {
      :host, :host([open]) { transition: opacity 0.2s ease; transform: none; }
    }
  `;

  /* ---------- lifecycle ---------- */

  firstUpdated() {
    if (isServer) return;
    this._ro = new ResizeObserver(() => this._measure());
    this._ro.observe(this);
    this._measure();
  }

  disconnectedCallback() {
    this._stop();
    this._ro?.disconnect();
    super.disconnectedCallback();
  }

  updated(changed) {
    if (changed.has('open')) {
      if (this.open) { this._measure(); this._start(); } else this._stop();
    }
    if (changed.has('jet')) this._sprites = null; // rebuild sprites for the new colour / brightness
  }

  _measure() {
    const r = this.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = Math.max(r.width / PW, r.height / PH);
    const w = PW * s;
    const h = PH * s;
    this._geo = {w: r.width, h: r.height, ox: (r.width - w) / 2, oy: -(h - r.height) * TOP_BIAS, k: s};
    const c = this.renderRoot.querySelector('canvas');
    if (c) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      this._dpr = dpr;
    }
  }

  /* ---------- water rendering ---------- */

  _seeds() {
    if (this._seedData) return this._seedData;
    const r = rng(7771);
    const make = (n) => Array.from({length: n}, () => [r(), r(), r(), r()]);
    this._seedData = {core: make(1100), spray: make(1000), mist: make(26)};
    return this._seedData;
  }

  /** Soft sprites, one per height band, tinted by the current light. Rebuilt when the light changes. */
  _buildSprites() {
    const j = this.jet || {};
    const bright = j.on === false ? 0 : Math.max(0, Math.min(1.5, j.brightness ?? 0));
    const light = rgbOf(j.colour || '#FF2038');
    const water = [178, 204, 235];
    const make = (rgb) => {
      const c = document.createElement('canvas');
      c.width = c.height = 48;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`);
      grad.addColorStop(0.35, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.55)`);
      grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 48, 48);
      return c;
    };
    const bands = 10;
    // The light MIXES the water towards its colour (strongest low on the plume); it never adds white.
    const band = Array.from({length: bands}, (_, i) => {
      const h = i / (bands - 1);
      const lightGain = 1.4 - 0.9 * h;
      const k = Math.max(0, Math.min(0.95, bright * (0.35 + 0.55 * lightGain)));
      return make(mix(water, light, k));
    });
    this._sprites = {band, light, bright, glow: make(light), white: make([255, 255, 255])};
  }

  _start() {
    if (this._raf || isServer) return;
    const t0 = performance.now();
    const loop = (now) => {
      this._raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      this._frame((now - t0) / 1000);
    };
    this._raf = requestAnimationFrame(loop);
  }

  _stop() {
    cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  _frame(t) {
    const canvas = this.renderRoot.querySelector('canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!this._sprites) this._buildSprites();
    const sp = this._sprites;
    const {ox, oy, k} = this._geo;
    const dpr = this._dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this._geo.w, this._geo.h);

    const X = (x) => ox + x * k;
    const Y = (y) => oy + y * k;
    const seeds = this._seeds();
    const H = HEIGHT;
    const bands = sp.band.length;
    const pick = (h) => sp.band[Math.min(bands - 1, Math.max(0, Math.round(h * (bands - 1))))];
    const waterY = BASE.y;

    // Lake wash and reflection are driven by the light only (not by the water).
    if (sp.bright > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      const [lr, lg, lb] = sp.light;
      const wash = ctx.createRadialGradient(X(BASE.x), Y(waterY + 28), 0, X(BASE.x), Y(waterY + 28), 190 * k);
      wash.addColorStop(0, `rgba(${lr},${lg},${lb},${0.16 * sp.bright})`);
      wash.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
      ctx.save();
      ctx.translate(0, 0);
      ctx.scale(1, 1);
      ctx.fillStyle = wash;
      ctx.fillRect(0, Y(waterY - 10), this._geo.w, Y(PH) - Y(waterY - 10));
      ctx.restore();
      // Broken, shimmering reflection column on the lake.
      for (let i = 0; i < 46; i++) {
        const r1 = ((i * 0.6180339) % 1);
        const depth = 8 + r1 * 170;
        const y = waterY + depth;
        const half = (4 + 22 * (depth / 170)) * (0.6 + 0.4 * Math.sin(t * 0.8 + i));
        const sx = BASE.x + Math.sin(t * 1.3 + i * 1.7) * 3 + (r1 - 0.5) * 6;
        const flicker = Math.pow(Math.max(0, Math.sin(t * (1.6 + (i % 5) * 0.4) + i * 2.3)), 2);
        const a = sp.bright * (0.22 * (1 - depth / 200)) * (0.25 + 0.75 * flicker);
        ctx.fillStyle = `rgba(${lr},${lg},${lb},${a})`;
        ctx.fillRect(X(sx - half), Y(y), 2 * half * k, Math.max(1.2, 2.2 * k));
      }
    }

    // Lake reflection of the water itself: very faint and broken up.
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < seeds.core.length; i += 3) {
      const [r1, r2, r3, r4] = seeds.core[i];
      const life = (t * (0.26 + 0.1 * r2) + r1 * 13.7) % 1;
      const zmax = H * (0.5 + 0.5 * Math.pow(r3, 0.45));
      const z = zmax * 4 * life * (1 - life);
      if (z > H * 0.45) continue;
      const rad = (0.5 + 1.2 * r2) + life * life * (2 + 14 * r3) * (zmax / H) * 0.3;
      const x = BASE.x + Math.cos(r4 * 6.28 + life) * rad + Math.sin(t * 1.9 + r1 * 30) * 2;
      const y = waterY + z * 0.45;
      const flick = (r1 * 7 + t * 0.7) % 1 > 0.55 ? 1 : 0.3;
      ctx.globalAlpha = 0.03 * flick;
      const s = (1.5 + 1.2 * r2) * 3.2 * k;
      ctx.drawImage(pick(z / H), X(x) - s, Y(y) - s * 0.5, s * 2, s);
    }

    // Mist hugging the surface.
    for (let i = 0; i < seeds.mist.length; i++) {
      const [r1, r2, r3, r4] = seeds.mist[i];
      const ang = r4 * 6.28 + t * 0.05;
      const rad = 4 + r3 * 34;
      const x = BASE.x + Math.cos(ang) * rad;
      const y = waterY - 3 - r1 * 9 + Math.sin(ang) * 3;
      const s = (16 + 22 * r2) * k;
      ctx.globalAlpha = 0.045;
      ctx.drawImage(pick(0.05), X(x) - s, Y(y) - s * 0.6, s * 2, s * 1.2);
    }

    // The jet: droplets rise, slow down, then fall back and drift outwards.
    for (let i = 0; i < seeds.core.length; i++) {
      const [r1, r2, r3, r4] = seeds.core[i];
      const life = (t * (0.26 + 0.1 * r2) + r1 * 13.7) % 1;
      const zmax = H * (0.5 + 0.5 * Math.pow(r3, 0.45)) * (0.94 + 0.06 * Math.sin(t * 0.6 + r1 * 40));
      const z = zmax * 4 * life * (1 - life);
      const h = z / H;
      const rad = (0.5 + 1.3 * r2) + life * life * (2.2 + 15 * r3) * (zmax / H) * 0.55;
      const sway = Math.sin(t * 0.45 + z * 0.02) * z * 0.018;
      const x = BASE.x + Math.cos(r4 * 6.28 + life * 0.8) * rad + sway;
      const y = waterY - z;
      const size = (1.7 + 1.5 * r2) * (1 + 0.9 * h) * (0.85 + 0.3 * Math.sin(t * 2 + r1 * 20)) * 2.1 * k;
      const fade = Math.min(1, life / 0.05) * (1 - Math.min(1, Math.max(0, (life - 0.86) / 0.14)));
      ctx.globalAlpha = 0.2 * fade;
      ctx.drawImage(pick(h), X(x) - size, Y(y) - size, size * 2, size * 2);
    }

    // Fine spray, falling and spreading around the column.
    for (let i = 0; i < seeds.spray.length; i++) {
      const [r1, r2, r3, r4] = seeds.spray[i];
      const life = (t * (0.18 + 0.1 * r2) + r1 * 9.3) % 1;
      const zmax = H * (0.74 + 0.26 * r3);
      const z = zmax * (1 - 0.93 * life * life);
      const rad = 1 + life * (6 + 26 * r2) * (0.4 + 0.6 * r3);
      const x = BASE.x + Math.cos(r4 * 6.28 + t * 0.05) * rad + Math.sin(t * 0.45 + z * 0.02) * z * 0.02;
      const y = waterY - z;
      const size = (0.9 + 1.1 * r2) * 2.2 * k;
      const fade = Math.min(1, life / 0.1) * (1 - Math.min(1, Math.max(0, (life - 0.8) / 0.2)));
      ctx.globalAlpha = 0.34 * fade;
      ctx.drawImage(pick(z / H), X(x) - size, Y(y) - size, size * 2, size * 2);
      // Occasional bright glints in the spray.
      if (i % 9 === 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28 * fade * Math.pow(Math.max(0, Math.sin(t * 5 + r1 * 40)), 4);
        ctx.drawImage(sp.white, X(x) - size * 0.5, Y(y) - size * 0.5, size, size);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // Base spotlights: small and restrained.
    if (sp.bright > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, sp.bright) * (0.32 + 0.05 * Math.sin(t * 1.3));
      const s = 30 * k;
      ctx.drawImage(sp.glow, X(BASE.x) - s, Y(BASE.y - 6) - s * 0.55, s * 2, s * 1.1);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- control panel ---------- */

  _emit(patch, commit) {
    this.dispatchEvent(new CustomEvent('gn-lighting', {detail: {patch, commit}, bubbles: true, composed: true}));
  }

  _close() {
    this.dispatchEvent(new CustomEvent('gn-scene-close', {bubbles: true, composed: true}));
  }

  _time(ms) {
    return ms ? new Intl.DateTimeFormat('en-GB', {timeZone: SCHEDULE.timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false}).format(new Date(ms)) : '';
  }

  render() {
    const j = this.jet || {on: true, colour: '#FF2038', brightness: 1};
    const inst = this.installation;
    const cmd = this.lighting?.command;
    const dev = this.lighting?.device || {};
    const on = j.on !== false;
    const pct = Math.round((j.brightness ?? 0) * 100);
    const preset = PRESETS.find((p) => p.colour === String(j.colour).toUpperCase());
    const target = inst ? inst.nominalKw * SCHEDULE.fullCycleHours : 0;
    const todayPct = target ? (inst.todayKwh / target) * 100 : 0;
    const copy = cmd ? STATUS_COPY[cmd.status] || {label: cmd.status, tone: 'idle'} : {label: i18n.getMessage('No command sent yet'), tone: 'idle'};
    const devTone = dev.configured === true ? 'ok' : dev.configured === false ? 'warn' : 'idle';
    const devLabel = dev.physicalEnabled === false
      ? i18n.getMessage('Physical control is switched off')
      : dev.configured === true ? i18n.getMessage('Connection ready')
        : dev.configured === false ? i18n.getMessage('Not configured') : i18n.getMessage('Checking…');
    const g = this._geo;
    return html`
      <img class="plate" src=${PLATE} alt=${i18n.getMessage('Jet d’Eau and the Geneva waterfront at night')} draggable="false"
        data-style-skip style="left:${g.ox}px;top:${g.oy}px;width:${PW * g.k}px;height:${PH * g.k}px" />
      <canvas aria-hidden="true"></canvas>
      <div class="vignette"></div>

      <div class="title">
        <button type="button" class="back" @click=${this._close}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#FFF1D2" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          ${i18n.getMessage('Back to city map')}
        </button>
        <div class="heading"><b data-i18n-skip>Jet d’Eau</b><span>${i18n.getMessage('Rade de Genève · lighting control')}</span></div>
      </div>

      <aside class="panel" aria-label=${i18n.getMessage('Lighting control')}>
        <div class="p-top">
          <div>
            <div class="p-id">${inst?.id ?? 'GN-001'}</div>
            <h2 data-i18n-skip>Jet d’Eau</h2>
          </div>
          <span class="chip" data-style-skip style="--c:#62d8ff"><i></i>${i18n.getMessage('Show active')}</span>
        </div>

        <div class="sec">
          <div class="lab">${i18n.getMessage('Installation')}<em>${i18n.getMessage('Water')}: <b style="color:#7be8b6">${i18n.getMessage('running')}</b></em></div>
          <div class="row"><span>${i18n.getMessage('Connected devices')}</span><b>${inst?.devices.online ?? 0} / ${inst?.devices.total ?? 0}</b></div>
          <div class="row"><span>${i18n.getMessage('Physical device')}</span>
            <span class=${classMap({chip: true, [`tone-${devTone}`]: true})}><i></i>${devLabel}</span></div>
          ${dev.configured === false && dev.reason ? html`<div class="muted">${dev.reason}</div>` : nothing}
        </div>

        <div class="sec">
          <div class="lab">${i18n.getMessage('Illumination')}</div>
          <div class="row">
            <span>${on ? i18n.getMessage('Lights on') : i18n.getMessage('Lights off')}</span>
            <button type="button" role="switch" class=${classMap({switch: true, on})} aria-checked=${on ? 'true' : 'false'}
              aria-label=${i18n.getMessage('Illumination on or off')} @click=${() => this._emit({on: !on}, true)}></button>
          </div>
          <div class="lab">${i18n.getMessage('Colour')}<em>${preset ? preset.label : i18n.getMessage('Custom')}</em></div>
          <div class="swatches" role="group" aria-label=${i18n.getMessage('Colour presets')}>
            ${PRESETS.map((p) => html`
              <button type="button" class=${classMap({sw: true, sel: preset?.id === p.id})} data-style-skip style="--c:${p.colour}"
                aria-label=${p.label} aria-pressed=${preset?.id === p.id ? 'true' : 'false'}
                @click=${() => this._emit({colour: p.colour, on: true}, true)}></button>`)}
            <label class=${classMap({custom: true, sel: !preset})} title=${i18n.getMessage('Custom colour')}>
              <input type="color" .value=${String(j.colour).toLowerCase()} aria-label=${i18n.getMessage('Custom colour')}
                @input=${(e) => this._emit({colour: e.target.value, on: true}, false)}
                @change=${(e) => this._emit({colour: e.target.value, on: true}, true)} />
            </label>
          </div>
          <div class="lab">${i18n.getMessage('Brightness')}<em>${pct}%</em></div>
          <input type="range" min="0" max="100" step="1" .value=${String(pct)} aria-label=${i18n.getMessage('Brightness')}
            @input=${(e) => this._emit({brightness: Number(e.target.value) / 100}, false)}
            @change=${(e) => this._emit({brightness: Number(e.target.value) / 100}, true)} />
        </div>

        <div class="sec">
          <div class="lab">${i18n.getMessage('Current configuration')}</div>
          <div class="cfg">
            <div><small>${i18n.getMessage('Colour')}</small><span class="dot" data-style-skip style="--c:${j.colour}"></span>${String(j.colour).toUpperCase()}</div>
            <div><small>${i18n.getMessage('Brightness')}</small>${on ? `${pct}%` : i18n.getMessage('Off')}</div>
            <div><small>${i18n.getMessage('Control mode')}</small>${i18n.getMessage('Manual · operator')}</div>
            <div><small>${i18n.getMessage('Live demand')}</small>${new Intl.NumberFormat('en-CH', {maximumFractionDigits: 1, minimumFractionDigits: 1}).format(this.powerKw)} kW</div>
          </div>
          <div class="row"><span>${i18n.getMessage('Energy today')}</span>
            <b>${new Intl.NumberFormat('en-CH', {maximumFractionDigits: 1}).format(inst?.todayKwh ?? 0)} <span class="muted" data-i18n-skip>/ ${new Intl.NumberFormat('en-CH', {maximumFractionDigits: 0}).format(target)} kWh</span></b></div>
          <div class="bar"><i data-style-skip style="width:${Math.min(100, todayPct)}%"></i></div>
        </div>

        <div class="sec">
          <div class="lab">${i18n.getMessage('Last command')}</div>
          <div class="cmd">
            <div class="st"><span class=${classMap({chip: true, [`tone-${copy.tone}`]: true})}><i></i>${copy.label}</span>
              <span class="muted">${cmd ? this._time(cmd.completedAt || cmd.requestedAt) : ''}</span></div>
            ${cmd?.requested ? html`<div>${cmd.requested.on ? `${cmd.requested.colour} · ${cmd.requested.brightness}%` : i18n.getMessage('Lights off')}${cmd.source ? html` <span class="muted">· ${cmd.source}</span>` : nothing}</div>` : nothing}
            ${cmd?.message ? html`<div class="muted">${cmd.message}</div>` : nothing}
            <div class="muted">${i18n.getMessage('Physical state: not confirmed (the webhook has no read-back).')}</div>
          </div>
        </div>
        <div class="grow"></div>
      </aside>
    `;
  }
}

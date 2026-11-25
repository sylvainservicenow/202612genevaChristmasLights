import {html, css, nothing, isServer} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {IMAGE, STATUS_META} from '../constants/geneva-config.js';

const STATUS_LABEL = {
  operational: () => i18n.getMessage('Operational'),
  'show-active': () => i18n.getMessage('Show active'),
  degraded: () => i18n.getMessage('Degraded'),
  offline: () => i18n.getMessage('Offline'),
  standby: () => i18n.getMessage('Standby')
};

const ASPECT = IMAGE.width / IMAGE.height;
const DUR = {none: 0, wheel: 160, smooth: 1100};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Layered 2.5D scene.
 *
 * One `.world` element is sized to the panorama and moved/scaled as a whole.
 * Every layer inside it (photo, illumination, Jet d'Eau, markers) is placed
 * with percentages of the world, i.e. in the same normalised coordinate
 * system, so alignment holds through pan, zoom and resize by construction.
 * Markers are counter-scaled so they keep a constant on-screen size.
 */
@customElement('geneva-scene-phase1')
export default class GenevaScene extends AIUXElement {
  @property({type: Array}) installations = [];
  @property({attribute: false}) jet = null;
  @property({type: String}) selectedId = '';
  @property({type: Boolean}) panelOpen = false;

  @state() _vp = {w: 1920, h: 1080};
  @state() _cam = {z: 1, cx: 0.5, cy: 0.5};
  @state() _mode = 'none';
  @state() _dragging = false;
  @state() _hoverId = '';
  @state() _loaded = false;

  static styles = css`
    :host {
      position: absolute;
      inset: 0;
      display: block;
      overflow: hidden;
      background: #050a1c;
    }
    .viewport {
      position: absolute;
      inset: 0;
      overflow: hidden;
      cursor: grab;
      touch-action: none;
      user-select: none;
    }
    .viewport.dragging { cursor: grabbing; }

    .world {
      position: absolute;
      left: 0;
      top: 0;
      transform-origin: 0 0;
      will-change: transform;
      transition: transform var(--dur, 0ms) cubic-bezier(0.22, 0.7, 0.1, 1);
    }
    .photo {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
      pointer-events: none;
      opacity: 0;
      filter: brightness(0.55) blur(10px);
      transform: scale(1.025);
      transition: opacity 1.8s ease, filter 2.4s ease, transform 3s cubic-bezier(0.2, 0.6, 0.2, 1);
    }
    .loaded .photo {
      opacity: 1;
      filter: contrast(1.02) saturate(1.04);
      transform: none;
    }
    .layer {
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0;
    }
    .loaded .layer { animation: layerIn 1.6s 1.1s ease both; }
    @keyframes layerIn { from { opacity: 0; } to { opacity: 1; } }

    /* Illumination: warm bloom (screen) and local dimming, per installation. */
    .glow, .dim, .jet {
      position: absolute;
      transform: translate(-50%, -50%);
      pointer-events: none;
      transition: opacity 1.2s ease;
    }
    .glow {
      aspect-ratio: 1;
      border-radius: 50%;
      mix-blend-mode: screen;
      background: radial-gradient(circle,
        rgba(255, 205, 128, 0.62) 0%,
        rgba(255, 176, 84, 0.22) 34%,
        rgba(255, 160, 60, 0) 70%);
      animation: breathe 6.5s ease-in-out infinite;
    }
    .dim {
      aspect-ratio: 1;
      border-radius: 50%;
      background: radial-gradient(circle,
        rgba(4, 9, 26, 0.92) 0%,
        rgba(4, 9, 26, 0.55) 45%,
        rgba(4, 9, 26, 0) 72%);
    }
    @keyframes breathe {
      0%, 100% { filter: brightness(0.9); }
      50% { filter: brightness(1.12); }
    }

    /* Jet d'Eau overlay: tintable and dimmable from state. */
    .jet {
      mix-blend-mode: screen;
      -webkit-mask-image: radial-gradient(ellipse 50% 50% at 50% 52%, #000 25%, transparent 72%);
      mask-image: radial-gradient(ellipse 50% 50% at 50% 52%, #000 25%, transparent 72%);
      background:
        linear-gradient(to top, var(--jet-c) 0%, transparent 85%);
    }
    .jet.pulse { animation: jetPulse 3.8s ease-in-out infinite; }
    @keyframes jetPulse {
      0%, 100% { filter: brightness(0.85); }
      50% { filter: brightness(1.2); }
    }

    /* Vignette keeps the HUD legible without hiding the city. */
    .vignette {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(ellipse 120% 100% at 50% 45%, transparent 55%, rgba(3, 7, 20, 0.5) 100%),
        linear-gradient(to bottom, rgba(3, 7, 20, 0.55) 0, transparent 14%),
        linear-gradient(to top, rgba(3, 7, 20, 0.7) 0, transparent 20%);
    }

    /* Markers */
    .mk {
      position: absolute;
      width: 0;
      height: 0;
      padding: 0;
      border: 0;
      background: none;
      cursor: pointer;
      z-index: 1;
    }
    .mk.sel, .mk.hov { z-index: 3; }
    .mk-i {
      position: absolute;
      left: 0;
      top: 0;
      transform: translate(-50%, -50%) scale(var(--inv, 1));
      transition: transform var(--dur, 0ms) cubic-bezier(0.22, 0.7, 0.1, 1);
    }
    .dot {
      position: relative;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--c);
      border: 2px solid rgba(255, 255, 255, 0.92);
      box-shadow: 0 0 0 3px rgba(5, 10, 28, 0.5), 0 0 14px var(--c);
      transition: transform 0.25s ease;
    }
    .mk:hover .dot, .mk:focus-visible .dot { transform: scale(1.25); }
    .mk:focus-visible { outline: none; }
    .mk:focus-visible .dot { box-shadow: 0 0 0 3px #fff, 0 0 18px var(--c); }
    .ring {
      position: absolute;
      inset: -2px;
      border-radius: 50%;
      border: 1.5px solid var(--c);
      opacity: 0;
      pointer-events: none;
    }
    .pulse .ring { animation: ping 2.4s ease-out infinite; }
    .pulse .ring.b { animation-delay: 1.2s; }
    .fast .ring { animation-duration: 1.4s; }
    .fast .ring.b { animation-delay: 0.7s; }
    @keyframes ping {
      0% { transform: scale(1); opacity: 0.9; }
      100% { transform: scale(3.2); opacity: 0; }
    }
    .sel .dot { transform: scale(1.35); }
    .sel .halo {
      position: absolute;
      inset: -9px;
      border-radius: 50%;
      border: 1.5px solid rgba(255, 255, 255, 0.85);
      box-shadow: 0 0 20px var(--c);
    }
    .tag {
      position: absolute;
      left: 20px;
      top: 50%;
      transform: translateY(-50%) translateX(-4px);
      white-space: nowrap;
      padding: 4px 9px;
      font: 600 11.5px/1 system-ui, -apple-system, 'Segoe UI', sans-serif;
      letter-spacing: 0.01em;
      color: #eef3ff;
      background: rgba(7, 14, 34, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 999px;
      backdrop-filter: blur(8px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease;
    }
    .tag.on { opacity: 1; transform: translateY(-50%); }

    /* Zoom controls */
    .controls {
      position: absolute;
      right: 24px;
      bottom: 118px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      z-index: 5;
      transition: right 0.5s ease;
    }
    .controls.shift { right: 424px; }
    .cbtn {
      width: 38px;
      height: 38px;
      display: grid;
      place-items: center;
      color: #dfe8ff;
      background: rgba(7, 14, 34, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 12px;
      backdrop-filter: blur(12px);
      cursor: pointer;
      font: 500 18px/1 system-ui, sans-serif;
      transition: background 0.2s ease, border-color 0.2s ease;
    }
    .cbtn:hover { background: rgba(20, 34, 72, 0.86); border-color: rgba(255, 255, 255, 0.28); }
    .cbtn:focus-visible { outline: 2px solid #ffd58a; outline-offset: 2px; }
    .cbtn svg { width: 17px; height: 17px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

    @media (prefers-reduced-motion: reduce) {
      .glow, .jet.pulse, .pulse .ring { animation: none; }
      .photo, .layer { transition: none; animation: none; opacity: 1; filter: none; transform: none; }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    if (!isServer) {
      this._onWheel = this._onWheel.bind(this);
    }
  }

  firstUpdated() {
    if (isServer) return;
    const vp = this.renderRoot.querySelector('.viewport');
    this._ro = new ResizeObserver(() => {
      const r = vp.getBoundingClientRect();
      if (r.width && r.height) this._vp = {w: r.width, h: r.height};
    });
    this._ro.observe(vp);
    vp.addEventListener('wheel', this._onWheel, {passive: false});
    const img = this.renderRoot.querySelector('.photo');
    if (img?.complete && img.naturalWidth) this._loaded = true;
  }

  disconnectedCallback() {
    this._ro?.disconnect();
    super.disconnectedCallback();
  }

  updated(changed) {
    if (changed.has('selectedId') || changed.has('panelOpen')) {
      const inst = this.installations.find((i) => i.id === this.selectedId);
      if (inst) this._focus(inst);
      else if (changed.has('selectedId') && changed.get('selectedId')) this.overview();
    }
  }

  /* ---------- camera ---------- */

  get _g() {
    const {w, h} = this._vp;
    const ww = Math.max(w, h * ASPECT);
    return {w, h, ww, wh: ww / ASPECT};
  }

  /** Screen translation for a camera, clamped so the photo always covers the view. */
  _tr(cam) {
    const g = this._g;
    const tx = clamp(g.w / 2 - cam.cx * g.ww * cam.z, g.w - g.ww * cam.z, 0);
    const ty = clamp(g.h / 2 - cam.cy * g.wh * cam.z, g.h - g.wh * cam.z, 0);
    return {tx, ty, g};
  }

  _set(cam, mode) {
    const z = clamp(cam.z, 1, IMAGE.maxZoom);
    const {tx, ty, g} = this._tr({...cam, z});
    // Store the clamped centre so later drags start from what is on screen.
    this._cam = {z, cx: (g.w / 2 - tx) / (g.ww * z), cy: (g.h / 2 - ty) / (g.wh * z)};
    this._mode = mode;
  }

  _focus(inst) {
    const g = this._g;
    const z = Math.min(inst.focusZoom || 2.4, IMAGE.maxZoom);
    // Keep the target clear of the detail panel when it is open.
    const ax = this.panelOpen && g.w > 1000 ? (g.w - 420) / 2 : g.w / 2;
    const ay = g.h * 0.46;
    this._set({
      z,
      cx: inst.x + (g.w / 2 - ax) / (g.ww * z),
      cy: inst.y + (g.h / 2 - ay) / (g.wh * z)
    }, 'smooth');
  }

  overview() {
    this._set({z: 1, cx: 0.5, cy: 0.5}, 'smooth');
  }

  _zoomBy(factor, px, py) {
    const g = this._g;
    const {tx, ty} = this._tr(this._cam);
    const ax = px ?? g.w / 2;
    const ay = py ?? g.h / 2;
    const z0 = this._cam.z;
    const z1 = clamp(z0 * factor, 1, IMAGE.maxZoom);
    const nx = (ax - tx) / (g.ww * z0);
    const ny = (ay - ty) / (g.wh * z0);
    const tx1 = ax - nx * g.ww * z1;
    const ty1 = ay - ny * g.wh * z1;
    this._set({z: z1, cx: (g.w / 2 - tx1) / (g.ww * z1), cy: (g.h / 2 - ty1) / (g.wh * z1)}, 'wheel');
  }

  _onWheel(e) {
    e.preventDefault();
    const r = this.renderRoot.querySelector('.viewport').getBoundingClientRect();
    this._zoomBy(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top);
  }

  _onPointerDown(e) {
    if (e.button !== 0 || e.target.closest('.mk') || e.target.closest('.controls')) return;
    this._drag = {x: e.clientX, y: e.clientY, cx: this._cam.cx, cy: this._cam.cy, moved: false, id: e.pointerId};
  }

  _onPointerMove(e) {
    const d = this._drag;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) {
      d.moved = true;
      this._dragging = true;
      e.currentTarget.setPointerCapture?.(d.id);
    }
    const g = this._g;
    const z = this._cam.z;
    this._set({z, cx: d.cx - dx / (g.ww * z), cy: d.cy - dy / (g.wh * z)}, 'none');
  }

  _onPointerUp() {
    this._drag = null;
    this._dragging = false;
  }

  /* ---------- render ---------- */

  _select(id) {
    this.dispatchEvent(new CustomEvent('gn-select', {detail: {id}, bubbles: true, composed: true}));
  }

  _overviewClick() {
    this.dispatchEvent(new CustomEvent('gn-overview', {bubbles: true, composed: true}));
  }

  _renderLayers() {
    return this.installations.map((i) => {
      const il = i.illumination;
      const glowOp = Math.max(0, il.level) * (il.glow ?? 0.4) * 0.55;
      const dimOp = Math.max(0, 1 - il.level) * 0.6;
      const size = `${(il.radius ?? 0.1) * 100}%`;
      return html`
        <div class="dim" data-style-skip style="left:${i.x * 100}%;top:${i.y * 100}%;width:${size};opacity:${dimOp}"></div>
        <div class="glow" data-style-skip style="left:${i.x * 100}%;top:${i.y * 100}%;width:${size};opacity:${glowOp}"></div>
      `;
    });
  }

  _renderJet() {
    const j = this.jet;
    if (!j) return nothing;
    const b = j.box;
    return html`
      <div
        data-style-skip
        class="jet ${j.pulse ? 'pulse' : ''}"
        style="--jet-c:${j.colour};left:${b.cx * 100}%;top:${b.cy * 100}%;width:${b.w * 100}%;height:${b.h * 100}%;opacity:${Math.min(1, j.brightness)};transform:translate(-50%,-50%) rotate(${b.tilt}deg)"
      ></div>
    `;
  }

  _renderMarker(i) {
    const meta = STATUS_META[i.status] || STATUS_META.operational;
    const sel = i.id === this.selectedId;
    const hov = i.id === this._hoverId;
    const showTag = sel || hov || this._cam.z >= 1.9;
    const pulse = ['show-active', 'degraded', 'offline'].includes(i.status);
    return html`
      <button
        data-style-skip
        class="mk ${sel ? 'sel' : ''} ${hov ? 'hov' : ''}"
        style="left:${i.x * 100}%;top:${i.y * 100}%;--c:${meta.colour}"
        aria-label="${i.name}, ${STATUS_LABEL[i.status]()}"
        aria-pressed=${sel ? 'true' : 'false'}
        @click=${() => this._select(i.id)}
        @pointerenter=${() => (this._hoverId = i.id)}
        @pointerleave=${() => (this._hoverId = '')}
        @focus=${() => (this._hoverId = i.id)}
        @blur=${() => (this._hoverId = '')}
      >
        <span class="mk-i ${pulse ? 'pulse' : ''} ${i.status === 'offline' || i.status === 'degraded' ? 'fast' : ''}">
          ${sel ? html`<span class="halo"></span>` : nothing}
          <span class="dot"><span class="ring"></span><span class="ring b"></span></span>
          <span class="tag ${showTag ? 'on' : ''}">${i.name}</span>
        </span>
      </button>
    `;
  }

  render() {
    const {tx, ty, g} = this._tr(this._cam);
    const z = this._cam.z;
    const dur = `${DUR[this._mode]}ms`;
    return html`
      <div
        role="group"
        aria-label=${i18n.getMessage('Geneva illumination map')}
        data-style-skip
        class="viewport ${this._dragging ? 'dragging' : ''} ${this._loaded ? 'loaded' : ''}"
        @pointerdown=${this._onPointerDown}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @pointercancel=${this._onPointerUp}
      >
        <div
          data-style-skip
          class="world"
          style="width:${g.ww}px;height:${g.wh}px;--dur:${dur};--inv:${1 / z};transform:translate(${tx}px,${ty}px) scale(${z})"
        >
          <img
            class="photo"
            src=${IMAGE.src}
            alt=${i18n.getMessage('Aerial view of Geneva at night with Christmas illuminations')}
            decoding="async"
            draggable="false"
            @load=${() => (this._loaded = true)}
          />
          <div class="layer">${this._renderJet()} ${this._renderLayers()}</div>
          <div class="layer">${this.installations.map((i) => this._renderMarker(i))}</div>
        </div>
        <div class="vignette"></div>
      </div>
      <div class="controls ${this.panelOpen ? 'shift' : ''}">
        <button class="cbtn" aria-label=${i18n.getMessage('Zoom in')} @click=${() => this._zoomBy(1.5)}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button class="cbtn" aria-label=${i18n.getMessage('Zoom out')} @click=${() => this._zoomBy(1 / 1.5)}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14" /></svg>
        </button>
        <button class="cbtn" aria-label=${i18n.getMessage('Back to city overview')} @click=${this._overviewClick}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
        </button>
      </div>
    `;
  }
}

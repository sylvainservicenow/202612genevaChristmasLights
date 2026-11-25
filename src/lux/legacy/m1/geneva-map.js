import {html, css, nothing, isServer, unsafeCSS} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {MAP, CAMERA_PRESET} from '../../../constants/geneva-config.js';
import {MAP_CSS} from '../../../map/generated/maplibre-css.js';
import {buildStyle} from '../../../map/geneva-style.js';
import {installationsGeoJSON, selectionGeoJSON, jetGeoJSON, statusColour} from '../../../map/geneva-geo.js';

const STATUS_LABEL = {
  operational: () => i18n.getMessage('Operational'),
  'show-active': () => i18n.getMessage('Show active'),
  degraded: () => i18n.getMessage('Degraded'),
  offline: () => i18n.getMessage('Offline'),
  standby: () => i18n.getMessage('Standby')
};

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l1.9 6.6 6.6 1.9-6.6 1.9L12 19.5l-1.9-6.6L3.5 11l6.6-1.9z" fill="currentColor"/></svg>';
const LABEL_ZOOM = 15.5;

/**
 * Geographical city view (MapLibre GL JS + OpenFreeMap + OpenStreetMap data).
 * The page owns state; this component renders it and emits
 * `gn-select` / `gn-overview` events.
 */
@customElement('geneva-map')
export default class GenevaMap extends AIUXElement {
  @property({type: Array}) installations = [];
  @property({attribute: false}) jet = null;
  @property({type: String}) selectedId = '';
  @property({type: Boolean}) panelOpen = false;

  @state() _status = 'loading'; // loading | ready | error
  @state() _tilt = false;

  static styles = [unsafeCSS(MAP_CSS), css`
    :host {
      position: absolute;
      inset: 0;
      display: block;
      overflow: hidden;
      background: #050a1c;
    }
    .map { position: absolute; inset: 0; }
    .map .maplibregl-canvas { outline: none; }
    .veil {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(ellipse 130% 105% at 50% 48%, transparent 58%, rgba(3, 7, 20, 0.55) 100%),
        linear-gradient(to bottom, rgba(3, 7, 20, 0.6) 0, transparent 13%),
        linear-gradient(to top, rgba(3, 7, 20, 0.7) 0, transparent 18%);
    }
    .boot {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      color: #8ea0c7;
      font: 500 12px/1 system-ui, sans-serif;
      letter-spacing: 0.24em;
      text-transform: uppercase;
      pointer-events: none;
      transition: opacity 1.2s ease;
    }
    .boot.done { opacity: 0; }
    .boot.err { opacity: 1; color: #ffb547; letter-spacing: 0.06em; text-transform: none; text-align: center; padding: 0 24px; }

    /* ---- pins ---- */
    .pin {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 0;
      border: 0;
      background: none;
      cursor: pointer;
      color: #fff;
      --c: #3ddc97;
    }
    .pin:focus-visible { outline: none; }
    .pin:focus-visible .head { box-shadow: 0 0 0 3px #fff, 0 0 20px var(--c); }
    .head {
      position: relative;
      width: 30px;
      height: 30px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      color: #fff8e6;
      background: radial-gradient(circle at 34% 28%, color-mix(in srgb, var(--c) 55%, #fff) 0%, var(--c) 62%, color-mix(in srgb, var(--c) 70%, #000) 100%);
      border: 2px solid #fff3d6;
      box-shadow: 0 0 0 3px rgba(5, 10, 28, 0.55), 0 6px 16px rgba(0, 0, 0, 0.55), 0 0 20px color-mix(in srgb, var(--c) 70%, transparent);
      animation: bob 3.6s ease-in-out infinite;
      transition: transform 0.3s cubic-bezier(0.22, 0.7, 0.1, 1);
    }
    .head svg { width: 15px; height: 15px; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.4)); }
    .pin:hover .head { transform: scale(1.14); }
    .pin.sel .head { transform: scale(1.28); animation-play-state: paused; }
    .pin.sel .head::after {
      content: '';
      position: absolute;
      inset: -9px;
      border-radius: 50%;
      border: 1.5px solid rgba(255, 224, 160, 0.9);
      box-shadow: 0 0 22px var(--c);
    }
    .pin.alert .head::before {
      content: '';
      position: absolute;
      inset: -2px;
      border-radius: 50%;
      border: 1.5px solid var(--c);
      animation: ping 2s ease-out infinite;
    }
    .stem {
      width: 2px;
      height: 30px;
      background: linear-gradient(to bottom, var(--c), rgba(255, 255, 255, 0));
      opacity: 0.85;
    }
    @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
    @keyframes ping { 0% { transform: scale(1); opacity: 0.9; } 100% { transform: scale(2.6); opacity: 0; } }
    .tag {
      position: absolute;
      left: 100%;
      top: 4px;
      margin-left: 10px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 6px 11px 7px;
      white-space: nowrap;
      text-align: left;
      background: rgba(7, 14, 34, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-left: 2px solid var(--c);
      border-radius: 8px;
      backdrop-filter: blur(10px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
      opacity: 0;
      transform: translateX(-6px);
      pointer-events: none;
      transition: opacity 0.25s ease, transform 0.25s ease;
    }
    .tag b { font: 600 12.5px/1.1 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #fff7e8; letter-spacing: 0.01em; }
    .tag i { font: 500 9.5px/1 system-ui, sans-serif; font-style: normal; letter-spacing: 0.14em; text-transform: uppercase; color: var(--c); }
    .pin.lbl .tag, .pin:hover .tag, .pin.sel .tag, .pin:focus-visible .tag, .zoomed .pin .tag { opacity: 1; transform: none; }

    /* ---- left vertical navigation ---- */
    .nav {
      position: absolute;
      left: 24px;
      top: 50%;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px;
      border-radius: 16px;
      background: rgba(7, 14, 34, 0.74);
      border: 1px solid rgba(255, 255, 255, 0.1);
      backdrop-filter: blur(16px) saturate(1.2);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.35);
      z-index: 5;
    }
    .nav hr { width: 22px; margin: 4px auto; border: 0; border-top: 1px solid rgba(255, 255, 255, 0.12); }
    .nb {
      position: relative;
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      color: #c9d6f2;
      background: none;
      border: 0;
      border-radius: 11px;
      cursor: pointer;
      transition: background 0.2s ease, color 0.2s ease;
    }
    .nb:hover { background: rgba(255, 255, 255, 0.09); color: #fff; }
    .nb.on { color: #ffd58a; background: rgba(255, 213, 138, 0.14); }
    .nb:focus-visible { outline: 2px solid #ffd58a; outline-offset: 1px; }
    .nb svg { width: 19px; height: 19px; stroke: currentColor; fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    .nb::after {
      content: attr(data-label);
      position: absolute;
      left: 100%;
      top: 50%;
      margin-left: 12px;
      transform: translateY(-50%);
      padding: 5px 9px;
      font: 500 11.5px/1 system-ui, sans-serif;
      white-space: nowrap;
      color: #eef3ff;
      background: rgba(7, 14, 34, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 7px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s ease;
    }
    .nb:hover::after, .nb:focus-visible::after { opacity: 1; }

    /* ---- MapLibre attribution, lifted clear of the indicator bar ---- */
    .maplibregl-ctrl-bottom-right { bottom: 96px; right: 14px; }
    .maplibregl-ctrl-attrib {
      font: 400 10px/1.3 system-ui, sans-serif;
      color: rgba(200, 214, 245, 0.7);
      background: rgba(5, 10, 28, 0.55);
      border-radius: 6px;
      padding: 2px 6px;
    }
    .maplibregl-ctrl-attrib a { color: rgba(220, 232, 255, 0.85); }

    @media (prefers-reduced-motion: reduce) {
      .head, .pin.alert .head::before { animation: none; }
    }
  `];

  firstUpdated() {
    if (!isServer) this._init();
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    this._markers?.forEach((m) => m.marker.remove());
    this._map?.remove();
    if (this._workerUrl) URL.revokeObjectURL(this._workerUrl);
    super.disconnectedCallback();
  }

  async _init() {
    try {
      const [mod, worker] = await Promise.all([
        import('maplibre-gl'),
        import('../../../map/generated/maplibre-worker-source.js')
      ]);
      const ml = mod.default ?? mod;
      this._ml = ml;
      // The worker ships inside the app bundle (only images are public assets).
      this._workerUrl = URL.createObjectURL(new Blob([worker.WORKER_SOURCE], {type: 'text/javascript'}));
      ml.setWorkerUrl(this._workerUrl);
      const map = new ml.Map({
        container: this.renderRoot.querySelector('.map'),
        style: buildStyle(),
        center: CAMERA_PRESET.center,
        zoom: CAMERA_PRESET.zoom,
        pitch: CAMERA_PRESET.pitch,
        bearing: CAMERA_PRESET.bearing,
        padding: CAMERA_PRESET.padding,
        maxPitch: 82,
        minZoom: MAP.minZoom,
        maxZoom: MAP.maxZoom,
        maxBounds: MAP.maxBounds,
        attributionControl: false,
        canvasContextAttributes: {antialias: true}
      });
      this._map = map;
      map.addControl(new ml.AttributionControl({compact: false}), 'bottom-right');
      map.on('error', (e) => {
        // A failed terrain tile must never take the city down.
        if (e?.sourceId === 'dem' && map.getTerrain?.()) map.setTerrain(null);
      });
      map.on('load', () => {
        this._status = 'ready';
        this._syncData();
        this._buildMarkers();
        this._onZoom();
        this._startTicker();
      });
      map.on('zoom', () => this._onZoom());
      map.on('move', () => this._sortMarkers());
    } catch (err) {
      this._status = 'error';
      this._err = err;
    }
  }

  /* ---------- data / markers ---------- */

  _inst(id) {
    return this.installations.find((i) => i.id === id);
  }

  _syncData() {
    const map = this._map;
    if (!map || this._status !== 'ready') return;
    map.getSource('inst')?.setData(installationsGeoJSON(this.installations));
    map.getSource('sel')?.setData(selectionGeoJSON(this._inst(this.selectedId)));
    map.getSource('jet')?.setData(jetGeoJSON(this._inst('GN-001'), this.jet));
  }

  _buildMarkers() {
    const ml = this._ml;
    this._markers = this.installations.map((i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pin';
      el.innerHTML = `<span class="head">${STAR}</span><span class="stem"></span><span class="tag"><b></b><i></i></span>`;
      el.querySelector('b').textContent = i.name;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dispatchEvent(new CustomEvent('gn-select', {detail: {id: i.id}, bubbles: true, composed: true}));
      });
      const marker = new ml.Marker({element: el, anchor: 'bottom', pitchAlignment: 'viewport', rotationAlignment: 'viewport'})
        .setLngLat([i.lng, i.lat])
        .addTo(this._map);
      return {id: i.id, el, marker};
    });
    this._updateMarkers();
    this._sortMarkers();
  }

  _updateMarkers() {
    this._markers?.forEach(({id, el}) => {
      const i = this._inst(id);
      if (!i) return;
      el.style.setProperty('--c', statusColour(i.status));
      el.classList.toggle('sel', id === this.selectedId);
      el.classList.toggle('lbl', Boolean(i.labelOverview));
      el.classList.toggle('alert', i.status === 'degraded' || i.status === 'offline');
      el.querySelector('i').textContent = STATUS_LABEL[i.status]();
      el.setAttribute('aria-label', `${i.name}, ${STATUS_LABEL[i.status]()}`);
      el.setAttribute('aria-pressed', id === this.selectedId ? 'true' : 'false');
    });
  }

  /** Nearer (lower on screen) pins draw above farther ones. */
  _sortMarkers() {
    if (!this._markers || !this._map) return;
    this._markers.forEach(({id, marker}) => {
      const i = this._inst(id);
      if (!i) return;
      const y = this._map.project([i.lng, i.lat]).y;
      marker.getElement().parentElement?.style.setProperty('z-index', String(id === this.selectedId ? 9999 : Math.round(y)));
    });
  }

  _onZoom() {
    this.renderRoot.querySelector('.map')?.classList.toggle('zoomed', this._map.getZoom() >= LABEL_ZOOM);
  }

  /** Gentle life: selection ring and fountain breathe. */
  _startTicker() {
    clearInterval(this._tick);
    let t = 0;
    this._tick = setInterval(() => {
      if (document.hidden || !this._map) return;
      t += 0.12;
      const k = 0.5 + 0.5 * Math.sin(t * 2.2);
      if (this.selectedId && this._map.getLayer('sel-ring')) {
        this._map.setPaintProperty('sel-ring', 'circle-stroke-opacity', 0.45 + 0.5 * k);
        this._map.setPaintProperty('sel-fill', 'circle-opacity', 0.14 + 0.16 * k);
      }
      if (this._map.getLayer('jet-plume') && this.jet?.pulse) {
        this._map.setPaintProperty('jet-plume', 'fill-extrusion-opacity', Math.min(0.9, (0.3 + 0.35 * Math.min(1, this.jet.brightness)) * (0.88 + 0.22 * k)));
      }
    }, 120);
  }

  updated(changed) {
    if (this._status !== 'ready') return;
    if (changed.has('installations') || changed.has('jet') || changed.has('selectedId')) {
      this._syncData();
      this._updateMarkers();
    }
    if (changed.has('selectedId') || changed.has('panelOpen')) {
      const inst = this._inst(this.selectedId);
      if (inst) this._flyTo(inst);
      else if (changed.get('selectedId')) this.overview();
    }
  }

  /* ---------- camera ---------- */

  _flyTo(inst) {
    const bearing = this._map.getBearing();
    this._map.flyTo({
      center: [inst.lng, inst.lat],
      zoom: inst.mapZoom || 16.8,
      pitch: 62,
      bearing,
      padding: {top: 70, bottom: 110, left: 90, right: this.panelOpen ? 430 : 0},
      speed: 0.7,
      curve: 1.5,
      essential: true
    });
  }

  overview() {
    this._map?.flyTo({
      center: CAMERA_PRESET.center,
      zoom: CAMERA_PRESET.zoom,
      pitch: CAMERA_PRESET.pitch,
      bearing: CAMERA_PRESET.bearing,
      padding: CAMERA_PRESET.padding,
      speed: 0.75,
      curve: 1.4,
      essential: true
    });
    this._tilt = false;
  }

  _overviewClick() {
    this.dispatchEvent(new CustomEvent('gn-overview', {bubbles: true, composed: true}));
    this.overview();
  }

  _zoom(d) { this._map?.easeTo({zoom: this._map.getZoom() + d, duration: 500}); }
  _rotate(d) { this._map?.easeTo({bearing: this._map.getBearing() + d, duration: 700}); }
  _toggleTilt() {
    this._tilt = !this._tilt;
    this._map?.easeTo({pitch: this._tilt ? 18 : 62, duration: 900});
  }

  /* ---------- render ---------- */

  _btn(tip, onClick, svg, on = false) {
    return html`<button class="nb ${on ? 'on' : nothing}" data-label=${tip} aria-label=${tip} @click=${onClick}>${svg}</button>`;
  }

  render() {
    const I = (d) => html`<svg aria-hidden="true" viewBox="0 0 24 24"><path d=${d} /></svg>`;
    return html`
      <div class="map"></div>
      <div class="veil"></div>
      <div class="boot ${this._status === 'ready' ? 'done' : this._status === 'error' ? 'err' : ''}">
        ${this._status === 'error'
          ? i18n.getMessage('The 3D city map could not start. WebGL may be unavailable in this browser.')
          : i18n.getMessage('Loading Geneva')}
      </div>
      <nav class="nav" aria-label=${i18n.getMessage('Map navigation')}>
        ${this._btn(i18n.getMessage('City overview'), this._overviewClick, I('M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'))}
        <hr />
        ${this._btn(i18n.getMessage('Zoom in'), () => this._zoom(0.8), I('M12 5v14M5 12h14'))}
        ${this._btn(i18n.getMessage('Zoom out'), () => this._zoom(-0.8), I('M5 12h14'))}
        <hr />
        ${this._btn(i18n.getMessage('Rotate left'), () => this._rotate(-30), I('M4 12a8 8 0 1 0 3-6.2M4 4v4h4'))}
        ${this._btn(i18n.getMessage('Rotate right'), () => this._rotate(30), I('M20 12a8 8 0 1 1-3-6.2M20 4v4h-4'))}
        ${this._btn(i18n.getMessage('Top-down / oblique view'), this._toggleTilt, I('M3 8l9-4 9 4-9 4zM3 13l9 4 9-4M3 17.5l9 4 9-4'), this._tilt)}
      </nav>
      ${nothing}
    `;
  }
}
